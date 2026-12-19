// 본체의 상시 화면 그리기 호출을 '살아 있는 화면'으로 바꾸는 도구 (한 번 쓰고 끝)
//   GiaReact.openSheet(c, 'k', MODEL, ACT)  → GiaReact.live(c, 'k', { get: () => (MODEL) }, ACT)
//   GiaReact.renderFeed(c, MODEL, ACT)      → GiaReact.live(c, 'feed', { get: () => (MODEL) }, ACT)   (renderChat→chatRoom, renderInbox→inbox)
// 바텀시트처럼 그때그때 여는 것(openReactSheet)은 그대로 둠.
import * as acorn from "acorn"; import * as walk from "acorn-walk"; import fs from "fs";
const SKIP = new Set(["openReactSheet"]);
const KIND = { renderFeed: "feed", renderChat: "chatRoom", renderInbox: "inbox" };
const ORDER = JSON.parse(fs.readFileSync("src/host/ORDER.json", "utf8")); let n = 0;
for (const f of ORDER) {
  const p = "src/host/" + f; let s = fs.readFileSync(p, "utf8");
  const ast = acorn.parse(s, { ecmaVersion: 2022, sourceType: "script", allowReturnOutsideFunction: true });
  const reps = [];
  for (const st of ast.body) {
    if (st.type !== "FunctionDeclaration" || SKIP.has(st.id.name)) continue;
    walk.full(st, c => {
      if (c.type !== "CallExpression" || c.callee.type !== "MemberExpression" || c.callee.object.name !== "GiaReact") return;
      const fn = c.callee.property.name, a = c.arguments, t = x => s.slice(x.start, x.end);
      if (fn === "openSheet" && a[1] && a[1].type === "Literal") reps.push([c.start, c.end, `GiaReact.live(${t(a[0])}, ${t(a[1])}, { get: () => (${t(a[2])}) }${a[3] ? ", " + t(a[3]) : ""})`]);
      else if (KIND[fn]) reps.push([c.start, c.end, `GiaReact.live(${t(a[0])}, '${KIND[fn]}', { get: () => (${t(a[1])}) }${a[2] ? ", " + t(a[2]) : ""})`]);
    });
  }
  reps.sort((x, y) => y[0] - x[0]).forEach(([a, b, r]) => { s = s.slice(0, a) + r + s.slice(b); n++; });
  fs.writeFileSync(p, s);
}
console.log("바꾼 곳", n);
