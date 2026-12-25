// React interaction checks in a simulated DOM; this does not test pixel layout.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (module, filename) =>
    module._compile(
      ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.CommonJS,
          esModuleInterop: true,
          target: ts.ScriptTarget.ES2022,
        },
      }).outputText,
      filename,
    );
}
const dom = new JSDOM('<!doctype html><div id="root"></div>', {
  url: "http://localhost/probability/",
});
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.IS_REACT_ACT_ENVIRONMENT = true;
dom.window.HTMLElement.prototype.scrollTo = () => {};
let events = [];
global.fetch = async (url, options = {}) => {
  if (url.endsWith("/api/auth"))
    return Response.json({ user: { username: "ui_test" }, csrf: "test" });
  if (url.endsWith("/api/workspace") && options.method === "POST") {
    const event = {
      ...JSON.parse(options.body),
      id: events.length + 1,
      createdAt: new Date().toISOString(),
    };
    events.push(event);
    return Response.json(event, { status: 201 });
  }
  if (url.endsWith("/api/workspace")) return Response.json({ events });
  throw Error("Unexpected request: " + url);
};
const React = require("react");
const { createRoot } = require("react-dom/client");
const Home = require("../src/App.tsx").default;
const root = createRoot(document.getElementById("root"));
const one = (selector) => {
  const element = document.querySelector(selector);
  assert.ok(element, selector);
  return element;
};
const button = (text) => {
  const element = [...document.querySelectorAll("button")].find(
    (x) => x.textContent.trim() === text,
  );
  assert.ok(element, text);
  return element;
};
const click = (element) => React.act(async () => element.click());
(async () => {
  try {
    await React.act(async () =>
      root.render(
        React.createElement(Home, {
          user: { username: "ui_test" },
          onAuth() {},
          onLogout() {},
        }),
      ),
    );
    assert.equal(document.querySelectorAll(".stat-card").length, 3);
    assert.equal(document.querySelectorAll(".question-row").length, 6);
    assert.equal(one(".issue-badge").textContent, "1");
    assert.equal(one(".review-note").open, false);
    await click(one(".review-note summary"));
    assert.equal(one(".review-note").open, true);
    const year = one('[aria-label="按年份筛选"]');
    await React.act(async () => {
      year.value = "2026";
      year.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
    assert.equal(document.querySelectorAll(".question-row").length, 6);
    await click(one('[aria-label="重置筛选"]'));
    await click(button("专注练习"));
    assert.ok(one(".question-drawer"));
    await click(one('[aria-label="关闭题目"]'));
    await click(one(".question-row"));
    assert.match(one(".drawer-header h2").textContent, /2026.*第\s*1\s*题/);
    await click(button("已熟悉，跳过"));
    assert.equal(events[0].kind, "familiar");
    assert.equal(document.querySelectorAll(".question-row").length, 5);
    assert.match(one(".drawer-header h2").textContent, /2026.*第\s*2\s*题/);
    await click(button("做对了"));
    assert.equal(events[1].kind, "attempt");
    assert.equal(one(".completion-track").getAttribute("aria-valuenow"), "1");
    assert.ok(
      document.querySelectorAll(".stat-card")[1].textContent.includes("100"),
    );
    await click(one('[aria-label="关闭题目"]'));
    await click(one('[role="switch"]'));
    assert.equal(document.querySelectorAll(".question-row").length, 6);
    assert.equal(
      document.querySelectorAll(".learning-state.familiar").length,
      1,
    );
    assert.equal(
      document.querySelectorAll(".learning-state.correct").length,
      1,
    );
    for (const title of [
      "我的错题本",
      "专题索引",
      "独立核对",
      "资料与版本",
      "学习统计",
      "刷题工作台",
    ])
      await click(button(title));
    assert.equal(one(".completion-track").getAttribute("aria-valuenow"), "1");
    await click(one(".mobile-toggle"));
    assert.ok(one(".sidebar").classList.contains("mobile-open"));
    await click(one(".nav-scrim"));
    assert.equal(one(".sidebar").classList.contains("mobile-open"), false);
    console.log(
      "PASS: filters, skip/next, familiarity toggle, saved result, progress, six views, reminder, mobile navigation.",
    );
  } finally {
    await React.act(async () => root.unmount());
    dom.window.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
