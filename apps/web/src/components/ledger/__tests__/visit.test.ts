import { afterEach, describe, expect, it, vi } from 'vitest';
import { visit } from '../use-query-param';

const router = { push: vi.fn(), replace: vi.fn() } as unknown as Parameters<typeof visit>[0];
const history = { pushState: vi.fn(), replaceState: vi.fn() };

describe('visit', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  const from = (pathname: string) => vi.stubGlobal('window', { location: { pathname }, history });

  it('changes the params of the page on screen without asking the server', () => {
    from('/activity');
    visit(router, 'replace', '/activity?q=grab');
    visit(router, 'push', '/activity');
    expect(history.replaceState).toHaveBeenCalledWith(null, '', '/activity?q=grab');
    expect(history.pushState).toHaveBeenCalledWith(null, '', '/activity');
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('takes the router to another page, as an Undo does after the user left this one', () => {
    from('/home');
    visit(router, 'push', '/activity/a1?q=grab');
    visit(router, 'replace', '/debts');
    expect(router.push).toHaveBeenCalledWith('/activity/a1?q=grab', { scroll: false });
    expect(router.replace).toHaveBeenCalledWith('/debts', { scroll: false });
    expect(history.pushState).not.toHaveBeenCalled();
  });
});
