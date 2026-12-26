// Report a problem in web-verify (`--only reports`): photos are picked and pasted up to four, shown in equal
// frames, opened full screen and removed, and Send uploads JPEGs before the row that names them, in landscape
// light and portrait dark. It leaves its reports and photos on the local stack: the app can't delete either.
import { Buffer } from 'node:buffer';

const FAIL_TEXT = "Couldn't open that photo. Try a PNG or JPEG.";

export async function verifyReports({ browser, base, storage, check, shot, settle }) {
  for (const { width, height, theme } of [
    { width: 1440, height: 900, theme: 'light' },
    { width: 390, height: 844, theme: 'dark' },
  ]) {
    const where = `at ${width} ${theme}`;
    const ctx = await browser.newContext({ storageState: storage, viewport: { width, height }, colorScheme: theme });
    await ctx.addInitScript((t) => localStorage.setItem('moni-theme', t), theme);
    const p = await ctx.newPage();
    const uploads = [];
    const rows = [];
    p.on('response', (response) => {
      const request = response.request();
      if (request.method() !== 'POST') return;
      if (request.url().includes('/object/report-images/')) uploads.push({ path: request.url().split('/report-images/')[1], ok: response.ok() });
      if (request.url().includes('/rest/v1/reports')) rows.push({ body: request.postDataJSON(), ok: response.ok() });
    });
    await p.goto(`${base}/settings/profile`);
    // Tall screenshots, drawn here so no fixture is needed.
    const files = await p.evaluate(() =>
      ['#8ECF9D', '#F5BE98', '#B9A7E8'].map((color, index) => {
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [1080, 3000];
        const g = canvas.getContext('2d');
        g.fillStyle = color;
        g.fillRect(0, 0, 1080, 3000);
        g.fillStyle = '#17181a';
        g.font = '700 200px sans-serif';
        g.fillText(`Screen ${index + 1}`, 120, 1500);
        return canvas.toDataURL('image/png').split(',')[1];
      }),
    );
    const png = (index) => ({ name: `${index}.png`, mimeType: 'image/png', buffer: Buffer.from(files[index], 'base64') });

    await p.getByRole('button', { name: /Report a problem/ }).click();
    const dialog = p.getByRole('dialog', { name: 'Report a problem' });
    const input = dialog.locator('input[type=file]');
    const frames = dialog.getByRole('button', { name: /^Open photo/ });
    await dialog.waitFor();
    await settle(p);
    await shot(p, `report-empty-${width}-${theme}`);
    await dialog.getByLabel('What went wrong').fill('The map is gone after Undo');

    await input.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a photo') });
    check(`${where}: a file that isn't a photo says so`, await dialog.getByText(FAIL_TEXT).waitFor({ timeout: 3000 }).then(() => true, () => false));
    await input.setInputFiles([png(0), png(1)]);
    await frames.nth(1).waitFor({ timeout: 10_000 }).catch(() => {});
    await dialog.getByLabel('What went wrong').evaluate((field, data) => {
      const bytes = Uint8Array.from(atob(data), (each) => each.charCodeAt(0));
      const clipboardData = new globalThis.DataTransfer();
      clipboardData.items.add(new File([bytes], 'pasted.png', { type: 'image/png' }));
      field.dispatchEvent(new globalThis.ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, files[2]);
    await frames.nth(2).waitFor({ timeout: 10_000 }).catch(() => {});
    check(`${where}: two picked photos and a pasted one show`, (await frames.count()) === 3, await frames.count());
    const boxes = await dialog.locator('.report-photo, .report-photo-add').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => [Math.round(r.width), Math.round(r.height), Math.round(r.top)].join()));
    check(`${where}: the photos and the next one to add are equal frames in one row`, boxes.length === 4 && new Set(boxes).size === 1, boxes);
    await settle(p);
    await shot(p, `report-photos-${width}-${theme}`);

    await frames.first().click();
    const viewer = p.getByRole('dialog', { name: 'Photo', exact: true });
    check(`${where}: a photo opens full screen`, await viewer.waitFor({ timeout: 5000 }).then(() => true, () => false));
    await settle(p);
    await shot(p, `report-viewer-${width}-${theme}`);
    await p.keyboard.press('Escape');
    await viewer.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
    check(`${where}: Esc closes the photo and keeps the report`, (await viewer.count()) === 0 && (await frames.count()) === 3);

    await input.setInputFiles([png(0), png(1)]);
    await frames.nth(3).waitFor({ timeout: 10_000 }).catch(() => {});
    check(`${where}: a fourth photo fills the row and no fifth fits`, (await frames.count()) === 4 && (await dialog.getByRole('button', { name: 'Add photos' }).count()) === 0);
    await dialog.getByRole('button', { name: 'Remove photo 2' }).click();
    check(`${where}: removing one leaves three`, (await frames.count()) === 3);

    await dialog.getByRole('button', { name: 'Send' }).click();
    const sent = await p.getByText('Report sent').waitFor({ timeout: 15_000 }).then(() => true, () => false);
    const [row] = rows;
    check(
      `${where}: Send uploads three JPEGs, then the row that names them`,
      sent && uploads.length === 3 && uploads.every((each) => each.ok && each.path.endsWith('.jpg')) && rows.length === 1 && row.ok && [...row.body.images].sort().join() === uploads.map((each) => each.path).sort().join(),
      { sent, uploads, row },
    );
    await ctx.close();
  }
}
