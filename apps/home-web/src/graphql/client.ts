import {
  ApolloClient,
  InMemoryCache,
  HttpLink,
  ApolloLink,
  Observable,
  split,
  type ErrorLike,
} from '@apollo/client';
import { CombinedGraphQLErrors, ServerError } from '@apollo/client/errors';
import { GraphQLWsLink } from '@apollo/client/link/subscriptions';
import { createClient } from 'graphql-ws';
import { getMainDefinition } from '@apollo/client/utilities';
import { ErrorLink } from '@apollo/client/link/error';
import { authService } from '../services/auth/AuthService';
import { config } from '../config';

type QueueCallback = (refreshed: boolean) => void;

const REFRESH_ELIGIBLE_HTTP_CODES = new Set(['TOKEN_EXPIRED', 'KEY_ROTATED']);

class TokenRefreshQueue {
  private isRefreshing = false;
  private pendingRequests: QueueCallback[] = [];

  public get refreshing(): boolean {
    return this.isRefreshing;
  }

  public enqueue(callback: QueueCallback): void {
    this.pendingRequests.push(callback);
  }

  private flush(refreshed: boolean): void {
    const callbacks = this.pendingRequests;
    this.pendingRequests = [];
    callbacks.forEach((cb) => cb(refreshed));
  }

  public async startRefresh(): Promise<boolean> {
    if (this.isRefreshing) {
      return false;
    }
    this.isRefreshing = true;

    try {
      const success = await authService.refreshToken();
      this.isRefreshing = false;
      this.flush(success);
      return success;
    } catch (err) {
      this.isRefreshing = false;
      this.flush(false);
      throw err;
    }
  }
}

const refreshQueue = new TokenRefreshQueue();

function parseServerErrorCode(error: ServerError): string | null {
  try {
    const parsed = JSON.parse(error.bodyText) as { code?: unknown };
    return typeof parsed.code === 'string' ? parsed.code : null;
  } catch {
    return null;
  }
}

function shouldAttemptRefresh(error: ErrorLike): boolean {
  if (CombinedGraphQLErrors.is(error)) {
    return error.errors.some(
      (err) => err.extensions?.code === 'UNAUTHENTICATED'
    );
  }

  if (ServerError.is(error) && error.statusCode === 401) {
    const code = parseServerErrorCode(error);
    if (code === 'TOKEN_INVALID') {
      return false;
    }
    return code === null || REFRESH_ELIGIBLE_HTTP_CODES.has(code);
  }

  return false;
}

function forwardWithRetryFlag(
  operation: ApolloLink.Operation,
  forward: ApolloLink.ForwardFunction,
  observer: {
    next: (v: ApolloLink.Result) => void;
    error: (e: unknown) => void;
    complete: () => void;
  }
): void {
  operation.setContext({ _authRetried: true });
  forward(operation).subscribe(observer);
}

const errorLink = new ErrorLink(({ error, operation, forward }) => {
  const alreadyRetried = Boolean(operation.getContext()._authRetried);
  if (alreadyRetried || !shouldAttemptRefresh(error)) {
    return;
  }

  if (refreshQueue.refreshing) {
    return new Observable<ApolloLink.Result>((observer) => {
      refreshQueue.enqueue((refreshed) => {
        if (!refreshed) {
          observer.error(error);
          return;
        }
        forwardWithRetryFlag(operation, forward, observer);
      });
    });
  }

  return new Observable<ApolloLink.Result>((observer) => {
    refreshQueue
      .startRefresh()
      .then((success) => {
        if (!success) {
          observer.error(error);
          return;
        }
        forwardWithRetryFlag(operation, forward, observer);
      })
      .catch((err) => {
        observer.error(err);
      });
  });
});

const baseApiUrl = config.apiUrl.replace(/\/$/, '');
const wsBaseUrl = baseApiUrl.replace(/^http/, 'ws');

const httpLink = new HttpLink({
  uri: `${baseApiUrl}/query`,
  credentials: 'include',
});

const wsLink = new GraphQLWsLink(
  createClient({
    url: `${wsBaseUrl}/query`,
  })
);

const splitLink = split(
  ({ query }) => {
    const definition = getMainDefinition(query);
    return (
      definition.kind === 'OperationDefinition' &&
      definition.operation === 'subscription'
    );
  },
  wsLink,
  httpLink
);

export const client = new ApolloClient({
  link: ApolloLink.from([errorLink, splitLink]),
  cache: new InMemoryCache({
    typePolicies: {
      User: {
        keyFields: ['id'],
      },
    },
  }),
});
