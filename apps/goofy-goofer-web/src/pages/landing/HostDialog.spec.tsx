import { defaultLobbyName } from './HostDialog';

describe('defaultLobbyName', () => {
  it("uses the player's name", () => {
    expect(defaultLobbyName('Ana')).toBe("Ana's Party");
  });

  it('falls back when the name is empty and respects the max length', () => {
    expect(defaultLobbyName('  ')).toBe("Goofy's Party");
    expect(defaultLobbyName('x'.repeat(16)).length).toBeLessThanOrEqual(28);
  });
});
