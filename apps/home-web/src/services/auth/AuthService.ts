import { config } from '../../config';
import { GetMeQuery } from '../../graphql/generated/graphql';

export type User = NonNullable<GetMeQuery['me']>;

const RETURN_URL_KEY = 'auth_return_url';

function isSafeRelativePath(path: string | null | undefined): path is string {
  return Boolean(path && path.startsWith('/') && !path.startsWith('//'));
}

export class AuthService {
  private static instance: AuthService;
  private readonly baseUrl: string;

  private constructor() {
    this.baseUrl = config.apiUrl ? config.apiUrl.replace(/\/$/, '') : '';
  }

  public static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  public login(returnUrl?: string): void {
    if (isSafeRelativePath(returnUrl)) {
      sessionStorage.setItem(RETURN_URL_KEY, returnUrl);
    }
    window.location.href = `${this.baseUrl}/auth/login/google`;
  }

  public consumeReturnUrl(): string | null {
    const returnUrl = sessionStorage.getItem(RETURN_URL_KEY);
    if (!returnUrl) {
      return null;
    }
    sessionStorage.removeItem(RETURN_URL_KEY);
    return isSafeRelativePath(returnUrl) ? returnUrl : null;
  }

  public async refreshToken(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
        credentials: 'include',
      });
      return res.ok;
    } catch (e) {
      console.error('RefreshToken failed', e);
      return false;
    }
  }

  public async logout(callApi = true): Promise<void> {
    sessionStorage.removeItem(RETURN_URL_KEY);
    if (!callApi) {
      return;
    }

    try {
      await fetch(`${this.baseUrl}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch (e) {
      console.error('Logout failed', e);
    }
  }
}

export const authService = AuthService.getInstance();
