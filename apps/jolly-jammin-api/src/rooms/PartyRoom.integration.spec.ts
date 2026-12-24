import type { AddressInfo } from 'node:net';
import { Client, type Room } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CLOSE_CODES, MESSAGE_TYPES, ROOM_NAME } from '@average.dev/jolly-jammin-shared';
import type { AppConfig } from '../config/env';
import { createPartyServer, type PartyServerInstance } from '../server';

/* eslint-disable @typescript-eslint/no-explicit-any */

const CONFIG: AppConfig = {
  nodeEnv: 'test',
  host: '127.0.0.1',
  port: 0,
  corsOrigin: '*',
  enableColyseusMonitor: false,
};

function stateReady(room: Room<any, any>): boolean {
  return Boolean(room.state?.players);
}

let stepCounter = 0;
function step(label: string): void {
  stepCounter += 1;
  if (process.env.DEBUG_STEPS) console.log(`[step ${stepCounter}] ${label}`);
}

async function waitFor(predicate: () => boolean, timeoutMs = 8000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe('PartyRoom (real Colyseus server)', () => {
  let server: PartyServerInstance;
  let baseWs = '';
  let baseHttp = '';

  beforeAll(async () => {
    server = createPartyServer(CONFIG);
    await server.gameServer.listen(0, '127.0.0.1');
    const address = server.httpServer.address() as AddressInfo;
    baseWs = `ws://127.0.0.1:${address.port}`;
    baseHttp = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await server.gameServer.gracefullyShutdown(false).catch(() => undefined);
  });

  it('runs a full lobby → game → lobby flow with two clients', async () => {
    const client = new Client(baseWs);
    const host: Room<any, any> = await client.create(ROOM_NAME, { playerName: 'Host', lobbyName: 'Test Room' });
    const guest: Room<any, any> = await new Client(baseWs).joinById(host.roomId, { playerName: 'Guest' });
    const errors: string[] = [];
    guest.onMessage(MESSAGE_TYPES.ERROR, (m: { message: string }) => errors.push(m.message));
    guest.onMessage(MESSAGE_TYPES.GAME_EVENT, () => undefined);
    host.onMessage(MESSAGE_TYPES.GAME_EVENT, () => undefined);

    await waitFor(() => stateReady(host) && stateReady(guest));
    await waitFor(() => host.state.players.size === 2 && guest.state.players.size === 2);
    step('joined');
    expect(host.state.lobbyName).toBe('Test Room');
    expect(host.state.players.get(host.sessionId).isLeader).toBe(true);
    expect(host.state.players.get(guest.sessionId).isLeader).toBe(false);

    // Lobby listing reflects the room.
    const listing = (await (await fetch(`${baseHttp}/api/lobbies`)).json()) as { lobbies: any[] };
    expect(listing.lobbies.find((l) => l.roomId === host.roomId)?.leaderName).toBe('Host');

    // Unique characters.
    host.send(MESSAGE_TYPES.SELECT_CHARACTER, { characterId: 'santa' });
    await waitFor(() => guest.state.players.get(host.sessionId)?.characterId === 'santa');
    guest.send(MESSAGE_TYPES.SELECT_CHARACTER, { characterId: 'santa' });
    await waitFor(() => errors.length === 1);
    guest.send(MESSAGE_TYPES.SELECT_CHARACTER, { characterId: 'snowman' });
    await waitFor(() => host.state.players.get(guest.sessionId)?.characterId === 'snowman');

    step('unique chars');
    // Guest cannot pick the mode or start.
    guest.send(MESSAGE_TYPES.SET_MODE, { kind: 'single', minigameId: 'frosty_tiles' });
    guest.send(MESSAGE_TYPES.START_PARTY);
    await waitFor(() => errors.length >= 3);

    host.send(MESSAGE_TYPES.SET_MODE, { kind: 'single', minigameId: 'frosty_tiles' });
    await waitFor(() => guest.state.modeKind === 'single');
    host.send(MESSAGE_TYPES.SET_READY, { ready: true });
    guest.send(MESSAGE_TYPES.SET_READY, { ready: true });
    await waitFor(() => host.state.players.get(guest.sessionId)?.isReady === true);
    host.send(MESSAGE_TYPES.START_PARTY);
    await waitFor(() => guest.state.phase === 'loading');
    expect(guest.state.currentMinigameId).toBe('frosty_tiles');
    expect(guest.state.entities.size).toBe(36);

    step('started');
    host.send(MESSAGE_TYPES.ASSETS_LOADED);
    guest.send(MESSAGE_TYPES.ASSETS_LOADED);
    await waitFor(() => guest.state.phase === 'playing', 10000);

    step('playing');
    // Input moves the player, with seq echoed back.
    guest.send(MESSAGE_TYPES.INPUT, { seq: 7, moveX: 1, moveZ: 0, jump: false, push: false });
    await waitFor(() => guest.state.players.get(guest.sessionId).lastInputSeq === 7);
    await waitFor(() => guest.state.players.get(guest.sessionId).x > 0.3 || guest.state.players.get(guest.sessionId).vx > 1);

    // Pause by the guest freezes everyone and names the guest.
    guest.send(MESSAGE_TYPES.PAUSE_GAME);
    await waitFor(() => host.state.pause.paused === true);
    expect(host.state.pause.pausedByName).toBe('Guest');

    step('paused');
    // End game: non-leader rejected, leader accepted.
    guest.send(MESSAGE_TYPES.END_GAME);
    await waitFor(() => errors.some((e) => /leader/i.test(e)));
    step('non-leader end rejected');
    host.send(MESSAGE_TYPES.END_GAME);
    await waitFor(() => host.state.phase === 'lobby' && guest.state.phase === 'lobby');
    expect(host.state.pause.paused).toBe(false);
    expect(host.state.entities.size).toBe(0);

    await guest.leave();
    await waitFor(() => host.state.players.size === 1);
    await host.leave();
  }, 30000);

  it('kicks players and disbands the party', async () => {
    const host: Room<any, any> = await new Client(baseWs).create(ROOM_NAME, { playerName: 'Host' });
    const guest: Room<any, any> = await new Client(baseWs).joinById(host.roomId, { playerName: 'Guest' });
    await waitFor(() => stateReady(host) && host.state.players.size === 2);
    let kickedReason = '';
    let kickedCode = 0;
    host.onMessage(MESSAGE_TYPES.ERROR, () => undefined);
    guest.onMessage(MESSAGE_TYPES.KICKED, (m: { reason: string }) => {
      kickedReason = m.reason;
    });
    guest.onLeave((code) => {
      kickedCode = code;
    });

    guest.send(MESSAGE_TYPES.KICK_PLAYER, { sessionId: host.sessionId });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(host.state.players.size).toBe(2);

    host.send(MESSAGE_TYPES.KICK_PLAYER, { sessionId: guest.sessionId });
    await waitFor(() => kickedReason !== '');
    await waitFor(() => host.state.players.size === 1);
    expect(kickedCode).toBe(CLOSE_CODES.KICKED);

    let disbanded = false;
    host.onMessage(MESSAGE_TYPES.PARTY_DISBANDED, () => {
      disbanded = true;
    });
    host.send(MESSAGE_TYPES.DISBAND_PARTY);
    await waitFor(() => disbanded);
  }, 15000);

  it('kicks a reconnecting player immediately without waiting for the reconnect timeout', async () => {
    const host: Room<any, any> = await new Client(baseWs).create(ROOM_NAME, { playerName: 'Host' });
    const guest: Room<any, any> = await new Client(baseWs).joinById(host.roomId, { playerName: 'Guest' });
    await waitFor(() => stateReady(host) && host.state.players.size === 2);
    const guestSessionId = guest.sessionId;
    const guestToken = guest.reconnectionToken;
    const roomId = host.roomId;

    // Simulate an abrupt disconnect so the server enters allowReconnection.
    (guest as any).connection.close(4900);
    await waitFor(() => host.state.players.get(guestSessionId)?.connected === false);

    const start = Date.now();
    host.send(MESSAGE_TYPES.KICK_PLAYER, { sessionId: guestSessionId });
    await waitFor(() => !host.state.players.has(guestSessionId), 2000);
    expect(Date.now() - start).toBeLessThan(2000);

    const pollStart = Date.now();
    let count = 2;
    while (count !== 1) {
      const res = (await (await fetch(`${baseHttp}/api/lobbies`)).json()) as {
        lobbies: { roomId: string; playerCount: number }[];
      };
      count = res.lobbies.find((l) => l.roomId === roomId)?.playerCount ?? 0;
      if (count !== 1) {
        if (Date.now() - pollStart > 2000) throw new Error(`lobby playerCount stayed at ${count}`);
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }

    await expect(new Client(baseWs).reconnect(guestToken)).rejects.toBeDefined();
    await host.leave();
  }, 15000);

  it('transfers leadership and updates lobby metadata and permissions', async () => {
    const host: Room<any, any> = await new Client(baseWs).create(ROOM_NAME, { playerName: 'Host' });
    const guest: Room<any, any> = await new Client(baseWs).joinById(host.roomId, { playerName: 'Guest' });
    await waitFor(() => stateReady(host) && stateReady(guest) && host.state.players.size === 2);

    const hostErrors: string[] = [];
    const guestErrors: string[] = [];
    host.onMessage(MESSAGE_TYPES.ERROR, (m: { message: string }) => hostErrors.push(m.message));
    guest.onMessage(MESSAGE_TYPES.ERROR, (m: { message: string }) => guestErrors.push(m.message));

    host.send(MESSAGE_TYPES.TRANSFER_LEADER, { sessionId: guest.sessionId });
    await waitFor(
      () =>
        host.state.players.get(guest.sessionId)?.isLeader === true &&
        host.state.players.get(host.sessionId)?.isLeader === false &&
        guest.state.players.get(guest.sessionId)?.isLeader === true &&
        guest.state.players.get(host.sessionId)?.isLeader === false,
    );

    const listing = (await (await fetch(`${baseHttp}/api/lobbies`)).json()) as {
      lobbies: { roomId: string; leaderName: string }[];
    };
    expect(listing.lobbies.find((l) => l.roomId === host.roomId)?.leaderName).toBe('Guest');

    host.send(MESSAGE_TYPES.SET_MODE, { kind: 'single', minigameId: 'frosty_tiles' });
    await waitFor(() => hostErrors.some((e) => /leader/i.test(e)));
    expect(host.state.modeKind).toBe('tournament');

    guest.send(MESSAGE_TYPES.SET_MODE, { kind: 'single', minigameId: 'frosty_tiles' });
    await waitFor(() => host.state.modeKind === 'single' && host.state.singleMinigameId === 'frosty_tiles');
    expect(guestErrors).toHaveLength(0);

    await host.leave();
    await guest.leave();
  }, 15000);

  it('removes a lobby immediately when its only player drops without leaving', async () => {
    const host: Room<any, any> = await new Client(baseWs).create(ROOM_NAME, { playerName: 'Ghost' });
    await waitFor(() => stateReady(host));
    const roomId = host.roomId;
    const listed = async (): Promise<boolean> => {
      const res = (await (await fetch(`${baseHttp}/api/lobbies`)).json()) as { lobbies: { roomId: string }[] };
      return res.lobbies.some((l) => l.roomId === roomId);
    };
    expect(await listed()).toBe(true);
    // Simulates closing the tab / reloading the page: the socket drops with no clean leave.
    // 4900 is an app-range code, so the server treats it as a non-consented (abnormal) leave.
    (host as any).connection.close(4900);
    const start = Date.now();
    while (await listed()) {
      if (Date.now() - start > 5000) throw new Error('lobby still listed after abrupt disconnect');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }, 15000);

  it('rejects joins once a game has started', async () => {
    const host: Room<any, any> = await new Client(baseWs).create(ROOM_NAME, { playerName: 'Host' });
    host.onMessage(MESSAGE_TYPES.GAME_EVENT, () => undefined);
    await waitFor(() => stateReady(host));
    host.send(MESSAGE_TYPES.SELECT_CHARACTER, { characterId: 'grumpy' });
    await waitFor(() => host.state.players.get(host.sessionId)?.characterId === 'grumpy');
    host.send(MESSAGE_TYPES.SET_READY, { ready: true });
    await waitFor(() => host.state.players.get(host.sessionId)?.isReady === true);
    step('t3 ready');
    host.send(MESSAGE_TYPES.START_PARTY);
    await waitFor(() => host.state.phase === 'loading');
    step('t3 loading');
    await expect(new Client(baseWs).joinById(host.roomId, { playerName: 'Late' })).rejects.toBeDefined();
    step('t3 rejected');
    host.send(MESSAGE_TYPES.END_GAME);
    await waitFor(() => host.state.phase === 'lobby');
    await host.leave();
  }, 15000);
});
