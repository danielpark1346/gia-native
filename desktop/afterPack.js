// 실행 파일에 Gia 아이콘·이름 넣기 (리눅스에서 굽기 때문에 직접 처리)
const fs = require('fs'), path = require('path');
exports.default = async function (ctx) {
  // 맥: 모든 사용자가 읽을 수 있게 (서명하기 전에)
  if (['mas', 'darwin'].includes(ctx.electronPlatformName)) { require('child_process').execFileSync('chmod', ['-R', 'a+rX', ctx.appOutDir]); return; }
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = require('resedit');
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  const pe = ResEdit.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'build/icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups.length ? groups[0].id : 1, groups.length ? groups[0].lang : 1033, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) { const v = ctx.packager.appInfo.version.split('.').map(Number);
    vi.setFileVersion(v[0], v[1], v[2], 0, 1033); vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'Gia', FileDescription: 'Gia', CompanyName: 'Gia', LegalCopyright: 'Gia', OriginalFilename: 'Gia.exe', InternalName: 'Gia' });
    vi.outputToResourceEntries(res.entries); }
  res.outputResource(pe); fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('  • exe 아이콘·정보 적용');
};
