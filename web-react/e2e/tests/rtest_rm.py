from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(); pg.goto('http://localhost:8766/orig.html'); pg.wait_for_timeout(1200)
    print(pg.evaluate("""async () => {
      const REF = { post_photos: [{ path: 'u/story/a.jpg', poster: null }], messages: [{ media_path: 'u/chat/x.jpg' }], stories: [] };
      const removed = [];
      const fake = { from: t => ({ select: c => ({ in: (col, vals) => Promise.resolve({ data: (REF[t] || []).filter(r => vals.includes(r[col])), error: null }) }) }),
        storage: { from: () => ({ remove: async a => { removed.push(...a); return {}; } }) } };
      sb = fake;
      await removeUnshared(['u/story/a.jpg', null, 'u/chat/own.jpg']);
      const r1 = removed.splice(0);
      await removeUnshared(['u/chat/x.jpg', 'u/chat/x-p.jpg']);
      const r2 = removed.splice(0);
      sb = { from: () => ({ select: () => ({ in: () => Promise.resolve({ data: null, error: { message: 'boom' } }) }) }), storage: { from: () => ({ remove: async a => { removed.push(...a); } }) } };
      await removeUnshared(['u/chat/y.jpg']);
      return JSON.stringify({ r1, r2, onError: removed });
    }"""))
    b.close()
