// 날짜 덩어리(「9월 11일(금)」 「12월 14일」)가 줄 끝에서 둘로 끊기지 않게 한 줄로 묶음
// 글자는 그대로 두고 감싸기만 해서 화면 글(innerText)과 시험이 찾는 글자는 같음
// 화면이 다시 그려지면(자식 바뀜) 다음 그림 틀에서 한 번 더 묶음
const RE = /\d{1,2}월 \d{1,2}일(?:\([월화수목금토일]\))?/g;

function wrap(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      const p = n.parentElement;
      if (!p || p.closest("script,style,textarea,svg,.nwd,[contenteditable]")) return NodeFilter.FILTER_REJECT;
      RE.lastIndex = 0;
      return RE.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const found = [];
  while (walker.nextNode()) found.push(walker.currentNode);
  for (const n of found) {
    const t = n.data, f = document.createDocumentFragment();
    let i = 0;
    RE.lastIndex = 0;
    for (let m; (m = RE.exec(t)); ) {
      if (m.index > i) f.append(t.slice(i, m.index));
      const s = document.createElement("span");
      s.className = "nwd";
      s.style.whiteSpace = "nowrap";
      s.textContent = m[0];
      f.append(s);
      i = m.index + m[0].length;
    }
    if (i < t.length) f.append(t.slice(i));
    n.replaceWith(f);
  }
}

if (document.body) {
  const opts = { childList: true, subtree: true };
  let queued = false;
  const mo = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      mo.disconnect();
      try { wrap(document.body); } finally { mo.observe(document.body, opts); }
    });
  });
  wrap(document.body);
  mo.observe(document.body, opts);
}
