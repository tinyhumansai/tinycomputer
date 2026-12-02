// Controls a page keeps inside open shadow roots, or inside frames of its
// own origin, where the accessibility tree gives them no ref: a plain
// `span` or `div` a component wires to a click and draws with a pointer, or
// an editable region. See `mod.rs` for why, and for the shapes of the
// replies.
//
// Called as `(op, options) => reply`. `find` looks for the controls under
// `options.scope` (a CSS selector, or null for the whole page) and marks
// each with `data-tc-deep`. `pressed` says whether the last press went where
// it was aimed. Every other `op` finds the one element carrying the mark
// `options.number` and acts on it or reads it, replying `{ gone: true }`
// when no element carries that mark, more than one does, or it no longer
// shows the words its ref was handed out with (`options.words`, when given).
((op, options) => {
  const MARK = 'data-tc-deep';
  const GUARD = Symbol.for('tinycomputer.deep.guard');
  // The most elements one look walks, and one action searches for its mark,
  // and the most nodes read for one control's words: past these, a page is
  // read no further.
  const BUDGET = 50000;
  const SEARCH = 200000;
  const TEXT_NODES = 2000;
  // Invisible format characters (zero-width spaces and joiners) come out, as
  // agent-browser takes them out of the names it shows.
  const squash = (text) => (text || '').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim();
  // Words as a control's are compared with the tree's lines: no spaces (the
  // tree drops those between the pieces of a row) and in lower case (it
  // shows text as drawn, `text-transform` and all).
  const keyOf = (text) => squash(text).replace(/\s+/g, '').toLowerCase();
  // The document a frame of the page's own origin shows, where it has one:
  // read as a shadow root is, since agent-browser looks for pointers in the
  // top document alone. Another site's frame cannot be read, and is passed
  // over.
  const inner = (node) => {
    if (!node || (node.localName !== 'iframe' && node.localName !== 'frame')) return null;
    try {
      const doc = node.contentDocument;
      return doc && doc.documentElement ? doc : null;
    } catch (error) {
      return null;
    }
  };
  // The frame element a document's root is drawn in, for a frame's own.
  const frameOf = (node) => {
    const parent = node.parentNode;
    if (!parent || parent.nodeType !== Node.DOCUMENT_NODE || parent === document) return null;
    try {
      return (parent.defaultView && parent.defaultView.frameElement) || null;
    } catch (error) {
      return null;
    }
  };
  // Up the tree the page is drawn from: a slotted element to the slot that
  // shows it, a shadow root's child to its host, a frame's root to the
  // frame.
  const up = (node) => node.assignedSlot || node.parentElement
    || (node.parentNode && node.parentNode.host) || frameOf(node) || null;
  // An element's style, read in its own window: a frame's element is laid
  // out by the frame.
  const styleOf = (element) => (element.ownerDocument.defaultView || window).getComputedStyle(element);
  // Inside a shadow root, as an element of any window's realm is.
  const shadowed = (element) => {
    const root = element.getRootNode();
    return root.nodeType === Node.DOCUMENT_FRAGMENT_NODE && Boolean(root.host);
  };
  // A frame the page shows: drawn, not hidden from people, and of some
  // size. A frame kept out of sight (an ad's, one preloaded) is not walked,
  // as nothing in it could be pressed.
  const frameShown = (frame) => {
    const rect = frame.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2 && drawn(frame) && !hidden(frame);
  };
  // The document of a frame of the page's own that it shows (`inner`).
  const shownInner = (node) => {
    const framed = inner(node);
    return framed && frameShown(node) ? framed : null;
  };
  // The elements drawn inside `node`: an open shadow root's children in
  // place of a host's own, what a slot shows in place of the slot, and the
  // document of a frame of the page's own origin that it shows. A closed
  // root cannot be read, and its host's own children are walked.
  const kids = (node) => {
    const framed = shownInner(node);
    if (framed) return [framed.documentElement];
    if (node.shadowRoot) return node.shadowRoot.children;
    if (node.localName === 'slot') {
      const shown = node.assignedElements();
      return shown.length ? shown : node.children;
    }
    return node.children;
  };
  // The same, text included.
  const nodes = (node) => {
    const framed = shownInner(node);
    if (framed) return [framed.documentElement];
    if (node.shadowRoot) return node.shadowRoot.childNodes;
    if (node.localName === 'slot') {
      const shown = node.assignedNodes();
      return shown.length ? shown : node.childNodes;
    }
    return node.childNodes;
  };
  const drawn = (element) => {
    let area = false;
    for (const rect of element.getClientRects()) {
      if (rect.width > 0 && rect.height > 0) {
        area = true;
        break;
      }
    }
    return area && (!element.checkVisibility
      || element.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  };
  // Hidden from people as the tree hides it: inside `hidden`, `inert`, or
  // `aria-hidden` content.
  const veiled = (element) => element.hidden || element.inert
    || element.getAttribute('aria-hidden') === 'true';
  const hidden = (element) => {
    for (let at = element; at; at = up(at)) if (veiled(at)) return true;
    return false;
  };
  // Left out of the tree altogether: hidden from people, or not drawn.
  const unshown = (element) => {
    if (veiled(element)) return true;
    const style = styleOf(element);
    return style.display === 'none' || style.visibility === 'hidden';
  };

  // What agent-browser's snapshot gives a ref of its own: a native control,
  // a role that is one, and a role it refs once named. Such an element is in
  // the tree already, and so is whatever a person presses inside a link or a
  // button.
  const INTERACTIVE = new Set(['button', 'link', 'textbox', 'checkbox', 'radio', 'combobox',
    'listbox', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'searchbox', 'slider',
    'spinbutton', 'switch', 'tab', 'treeitem']);
  const NAMED = new Set(['heading', 'cell', 'gridcell', 'columnheader', 'rowheader', 'listitem',
    'article', 'region', 'main', 'navigation']);
  const BY_CONTENT = new Set(['heading', 'cell', 'gridcell', 'columnheader', 'rowheader']);
  const IMPLICIT = {
    h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading',
    td: 'cell', th: 'columnheader', li: 'listitem', article: 'article', main: 'main', nav: 'navigation',
  };
  const PRESSED_WITH = 'a[href], button, [role=button], [role=link], [role=menuitem], '
    + '[role=option], [role=tab], [role=checkbox], [role=radio], [role=switch]';
  // What takes a press or keys of its own: inside a control, a press there
  // is that control's, not the one aimed at.
  const CONTROLS = `${PRESSED_WITH}, input, select, textarea, summary, [onclick], `
    + `[contenteditable=""], [contenteditable="true"], [${MARK}]`;
  const role = (element) => (element.getAttribute('role') || '').trim().toLowerCase().split(/\s+/)[0]
    || IMPLICIT[element.localName] || '';
  const inTree = (element) => {
    const tag = element.localName;
    if (['button', 'select', 'textarea', 'iframe'].includes(tag)) return true;
    if (tag === 'a') return element.hasAttribute('href');
    if (tag === 'input') return element.type !== 'hidden';
    const named = role(element);
    if (INTERACTIVE.has(named)) return true;
    return NAMED.has(named) && Boolean(squash(element.getAttribute('aria-label'))
      || element.hasAttribute('aria-labelledby')
      || (BY_CONTENT.has(named) && squash(element.textContent)));
  };

  // The text drawn inside `element`, through the shadow roots its own
  // `innerText` never enters: up to `most` characters, a space around each
  // block.
  const SILENT = new Set(['style', 'script', 'template', 'noscript']);
  const drawnText = (element, most) => {
    let said = '';
    let read = 0;
    const stack = [element];
    while (stack.length && said.length < most && read < TEXT_NODES) {
      const node = stack.pop();
      read += 1;
      if (node === ' ') {
        said += ' ';
      } else if (node.nodeType === Node.TEXT_NODE) {
        said += node.data;
      } else if (node.nodeType === Node.ELEMENT_NODE && !SILENT.has(node.localName)) {
        const display = node === element ? 'inline' : styleOf(node).display;
        if (display === 'none') continue;
        const block = !['inline', 'contents'].includes(display);
        const children = nodes(node);
        if (block) stack.push(' ');
        for (let index = children.length - 1; index >= 0; index -= 1) stack.push(children[index]);
        if (block) stack.push(' ');
      }
    }
    return said;
  };
  const label = (element) => squash(element.getAttribute('aria-label'))
    || squash(element.getAttribute('aria-placeholder')) || squash(element.getAttribute('title'));
  // The words a control shows, at most `longest` characters: an editable
  // region's label, since what was typed into it names nothing (and may be
  // private); any other's rendered text, else the text drawn by components
  // inside it, else its label.
  const words = (element, longest) => {
    const said = element.isContentEditable ? label(element)
      : squash(element.innerText) || squash(drawnText(element, longest * 2)) || label(element);
    return said.length > longest ? `${said.slice(0, longest - 1)}…` : said;
  };
  // Two drawn frames, or 100 ms in a tab that draws none.
  const frames = () => new Promise((resolve) => {
    const timer = setTimeout(resolve, 100);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    }));
  });
  // An element by tag, id, and class, as agent-browser names a cover.
  const describe = (node) => {
    let said = (node && node.localName) || 'nothing';
    if (node && node.id) said += `#${node.id}`;
    else if (node && typeof node.className === 'string' && node.className.trim()) {
      said += `.${node.className.trim().split(/\s+/).slice(0, 2).join('.')}`;
    }
    return said;
  };

  // Where each control's words show among the text of the page, counted as
  // the tree shows its lines (`merge.rs`): the outermost nodes whose whole
  // text is those words, leaving out what the tree leaves out (text hidden
  // from people, and text inside a control the tree names itself, which no
  // line of words around it can hold either). A control is the `seen`th of
  // `of` such places; `merge.rs` puts it there only when the tree shows its
  // words as many times. Live, a sold-out row's own "Select" came before the
  // listed ones, and placing each control on the next line with its words
  // put every later one a row too early.
  const places = (base, controls, longest) => {
    const keys = new Set();
    for (const control of controls) {
      if (control.text && control.text.length < longest) {
        control.key = keyOf(control.text);
        if (control.key) keys.add(control.key);
      }
    }
    const spots = new Map();
    if (!keys.size) return spots;
    const longestKey = Math.max(...[...keys].map((key) => key.length));
    // Each node's words without spaces, as `keyOf` makes them; null for a
    // node no line of words can stand for (it holds a control the tree
    // names itself) or with more words than any control's.
    const said = new Map();
    const stack = [{ node: base, children: null, at: 0, text: '' }];
    let walked = 0;
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.children === null) {
        walked += 1;
        if (walked > BUDGET) return spots;
        const { node } = top;
        top.children = [];
        if (node.nodeType === Node.TEXT_NODE) top.text = keyOf(node.data);
        else if (node.nodeType !== Node.ELEMENT_NODE || SILENT.has(node.localName) || unshown(node)) top.text = '';
        else if (node !== base && inTree(node) && !inner(node)) top.text = null;
        else top.children = nodes(node);
      }
      if (top.at < top.children.length) {
        stack.push({ node: top.children[top.at], children: null, at: 0, text: '' });
        top.at += 1;
        continue;
      }
      stack.pop();
      const text = top.text !== null && top.text.length <= longestKey ? top.text : null;
      said.set(top.node, text);
      const parent = stack[stack.length - 1];
      if (parent) parent.text = parent.text === null || text === null ? null : parent.text + text;
    }
    const shows = new Map();
    const order = [base];
    while (order.length) {
      const node = order.pop();
      const text = said.get(node);
      if (text === undefined) continue;
      if (text && keys.has(text)) {
        if (!shows.has(text)) shows.set(text, []);
        shows.get(text).push(node);
        continue;
      }
      const children = nodes(node);
      for (let index = children.length - 1; index >= 0; index -= 1) order.push(children[index]);
    }
    for (const control of controls) {
      const list = control.key ? shows.get(control.key) || [] : [];
      for (let at = control.element; at; at = up(at)) {
        const seen = list.indexOf(at);
        if (seen >= 0) {
          spots.set(control.element, { seen, of: list.length });
          break;
        }
        if (at === base) break;
      }
    }
    return spots;
  };

  // A press the page's framework wired to the element itself, as the
  // framework's own record on the element keeps it: React's props
  // (`__reactProps$…`, `__reactEventHandlers$…` before React 17), Preact's
  // listeners (`l`, `_listeners` where names are kept: `click`, or
  // `clickfalse` with the capture flag), Vue's invokers (`_vei`, a property
  // or, in newer Vue, a symbol of that name: `onClick`),
  // and the handlers Svelte and Solid delegate from the page's root
  // (`__click`, `$$click`), for the press a mouse makes: a click, or a
  // mouse or pointer button going down or up (Preact's names in any case,
  // as it keeps a name's case where the element has no property of it). A
  // touch's handler does not count: a press here sends the mouse's events,
  // never a touch's, so a control only a touch runs (a carousel wires its
  // swipe that way) would be listed and never answer one. Such an
  // element may show no pointer, no role
  // and no tab stop: live, a hotel shop's place suggestions were plain
  // boxes whose click Preact added, and an agent had nothing to press. A
  // listener added with `addEventListener` alone leaves nothing a page
  // script can read, and is not seen.
  const REACT_PRESS = /^on(Click|MouseDown|MouseUp|PointerDown|PointerUp)(Capture)?$/;
  const PREACT_PRESS = /^(click|mousedown|mouseup|pointerdown|pointerup)(true|false)?$/i;
  const VUE_PRESS = /^on(click|mousedown|mouseup|pointerdown|pointerup)(once|capture|passive)*$/i;
  // The most elements a control a listener alone made may hold: past them
  // it wraps a part of the page (`wraps`). And the most elements looking
  // inside the page's own candidates may walk in one look, all of them
  // together.
  const HELD_MOST = 300;
  const INSPECT_MOST = 20 * HELD_MOST;
  const DELEGATED = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup']
    .flatMap((type) => [`__${type}`, `$$${type}`]);
  const handles = (store, names) => {
    if (!store || typeof store !== 'object') return false;
    for (const name of Object.keys(store)) {
      if (names.test(name) && store[name]) return true;
    }
    return false;
  };
  const listens = (element) => {
    try {
      if (handles(element.l, PREACT_PRESS) || handles(element._listeners, PREACT_PRESS)
        || handles(element._vei, VUE_PRESS)) return true;
      for (const key of Object.getOwnPropertySymbols(element)) {
        if (key.description === '_vei' && handles(element[key], VUE_PRESS)) return true;
      }
      for (const name of DELEGATED) if (element[name]) return true;
      for (const key of Object.keys(element)) {
        if (!key.startsWith('__reactProps$') && !key.startsWith('__reactEventHandlers$')) continue;
        const props = element[key];
        if (props && typeof props === 'object') {
          for (const name of Object.keys(props)) {
            if (REACT_PRESS.test(name) && typeof props[name] === 'function') return true;
          }
        }
      }
    } catch (error) {
      return false;
    }
    return false;
  };
  // Marks and lists the controls, in the order the page draws them.
  const find = ({ scope, next, keep, most, longest }) => {
    const pointers = new Map();
    const pointer = (element) => {
      if (!pointers.has(element)) pointers.set(element, styleOf(element).cursor === 'pointer');
      return pointers.get(element);
    };
    // How an element responds: `editable`, the outermost element of an
    // editable region; `clickable`, a click handler of its own, or a
    // pointer its parent does not show (a pointer inherited from a row is
    // the row's); `focusable`, a tab stop. Null for none of these: a
    // listener a framework wired with none of them is told by `listens`.
    const kindOf = (element) => {
      const parent = up(element);
      if (element.isContentEditable) return parent && parent.isContentEditable ? null : 'editable';
      if (element.hasAttribute('onclick') || typeof element.onclick === 'function') return 'clickable';
      if (pointer(element) && !(parent && pointer(parent))) return 'clickable';
      if (element.hasAttribute('tabindex') && element.tabIndex >= 0) return 'focusable';
      return null;
    };
    // Whether agent-browser's look for pointers refs `element` in the page's
    // own document: as `kindOf` reads it, and any tab stop that is not -1.
    const engineSees = (element) => Boolean(kindOf(element))
      || (element.hasAttribute('tabindex') && element.getAttribute('tabindex') !== '-1');
    // A control the tree or that look has: a field, a button or a link, a
    // control's role, a summary, a handler, a tab stop, editing, or a
    // pointer its parent does not show.
    const pressable = (element) => {
      const tag = element.localName;
      if (['button', 'select', 'textarea', 'summary'].includes(tag)) return true;
      if (tag === 'a' && element.hasAttribute('href')) return true;
      if (tag === 'input') return element.type !== 'hidden';
      return INTERACTIVE.has(role(element)) || engineSees(element) || element.isContentEditable;
    };
    // Whether a control a listener alone made wraps a part of the page
    // rather than being one control of it: a box over half its window; one
    // around more elements than a control holds; one showing more words
    // than two controls' names; or one around controls the tree or
    // agent-browser's look for pointers has already and shows, inside its
    // own open shadow roots and frames too, unless it shows words of its own
    // beside them (`OWN_WORDS` letters or digits) and they fill less than
    // half of it. Frameworks wire whole panels and pages to a click (to
    // close a menu, or stop a press going further), and a date box around
    // the dates a person presses, and none of them is a control a person
    // would press; but a recent search's row around the "×" that removes it
    // is one, pressed beside the "×" as a card is beside its own button
    // (`aimAt`). A hidden control replaces nothing: what hides a whole part
    // of the page, `display: none`, `hidden`, `inert` or `aria-hidden`, is
    // passed over with all it holds, though never `visibility: hidden`, which
    // a control inside may set back to visible, and whose own words are not
    // shown.
    const OWN_WORDS = 3;
    const shownText = (node) => {
      let said = '';
      for (const child of nodes(node)) if (child.nodeType === Node.TEXT_NODE) said += child.data;
      return said;
    };
    const letters = (text) => (text.match(/[\p{L}\p{N}]/gu) || []).length;
    // The elements looking inside the page's own candidates may still walk
    // in this look (`INSPECT_MOST`), whether each is kept or not: a page of
    // thousands of boxes a framework wired around its controls, none of
    // them kept, never has every one of them looked inside. Once it is
    // spent, the page's own candidates are passed over; a component's and a
    // frame's never spend it.
    let inspecting = INSPECT_MOST;
    const wraps = (element, spend) => {
      const view = element.ownerDocument.defaultView || window;
      const rect = element.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area > 0.5 * view.innerWidth * view.innerHeight) return true;
      // The letters and digits it shows outside the controls it holds, and
      // the area those controls fill.
      let own = letters(shownText(element));
      let filled = 0;
      let holding = false;
      const inner = [...kids(element)];
      for (let counted = 0; inner.length; counted += 1) {
        if (counted >= HELD_MOST) return true;
        if (spend) {
          if (inspecting <= 0) return true;
          inspecting -= 1;
        }
        const at = inner.pop();
        const style = styleOf(at);
        if (veiled(at) || style.display === 'none') continue;
        if (pressable(at) && drawn(at)) {
          const box = at.getBoundingClientRect();
          holding = true;
          filled += box.width * box.height;
          continue;
        }
        if (style.visibility === 'visible') own += letters(shownText(at));
        inner.push(...kids(at));
      }
      if (holding && (own < OWN_WORDS || filled * 2 >= area)) return true;
      return squash(element.innerText).length > 2 * longest;
    };
    let base = document.documentElement;
    if (scope) {
      try {
        base = document.querySelector(scope);
      } catch (error) {
        base = null;
      }
    }
    if (!base) return { found: [], next };
    const picks = [];
    const picked = new Set();
    // The picks a listener alone made controls of (`listens`), and those in
    // the page's own document (all of them listeners'), of which those a
    // later pick inside made holders of: left out below, they take none of
    // the room, so the rows inside nested boxes stay within reach.
    const heard = new Set();
    const paged = new Set();
    const pagedHolders = new Set();
    // Every element still marked: a mark not handed out again comes off.
    const marked = [];
    const stack = [[document.documentElement, false]];
    let walked = 0;
    while (stack.length && walked < BUDGET) {
      const [element, outer] = stack.pop();
      walked += 1;
      if (element.hasAttribute(MARK)) marked.push(element);
      const inside = outer || element === base;
      const children = kids(element);
      for (let index = children.length - 1; index >= 0; index -= 1) stack.push([children[index], inside]);
      // What a shadow root or a frame of the page's own holds, and in the
      // page's own document only what a framework's listener alone wires:
      // the tree, and agent-browser's look for pointers, reach the rest. Of
      // the page's own, no more than twice what `most` can list, holders
      // aside, and none once looking inside them is spent: each past that
      // would cost a look at what it holds (`wraps`) only to be left out
      // below.
      const framed = element.ownerDocument !== document;
      const own = shadowed(element) || framed;
      if (!inside) continue;
      if (!own && (element === document.documentElement || element === document.body
        || paged.size - pagedHolders.size >= 2 * most || inspecting <= 0
        || !listens(element))) continue;
      if (inTree(element)) continue;
      // A frame's own root and body are its page, never a control in it.
      if (framed && (element === element.ownerDocument.documentElement
        || element === element.ownerDocument.body)) continue;
      // A label pressed for a field the tree has is that field.
      if (element.localName === 'label' && element.control && inTree(element.control)
        && !unshown(element.control)) continue;
      // In the page's own document, an element agent-browser already finds
      // by its pointer, handler, tab stop or editing is left to it.
      if (!own && engineSees(element)) continue;
      const seen = kindOf(element);
      // The page's own document's listener was read above, once.
      const kind = seen || (!own || listens(element) ? 'clickable' : null);
      if (!kind || veiled(element) || !drawn(element)) continue;
      // The outermost of nested controls, though a field inside a pressable
      // row is a field of its own, and a control a listener alone made
      // gives way to the ones inside it (below); nothing inside a control
      // the tree has, or hidden from people.
      let kept = true;
      for (let at = up(element); at && kept; at = up(at)) {
        kept = !veiled(at) && !at.matches(PRESSED_WITH)
          && !(picked.has(at) && !heard.has(at) && (kind !== 'editable' || at.isContentEditable));
      }
      if (!kept || (!seen && wraps(element, !own))) continue;
      picks.push({ element, kind });
      picked.add(element);
      if (!seen) heard.add(element);
      if (!own) paged.add(element);
      for (let at = up(element); at; at = up(at)) if (paged.has(at)) pagedHolders.add(at);
    }
    // A control a listener alone made that holds another control is the
    // box around them (a list wired as a whole, a card around its rows):
    // the ones inside are what a person presses.
    const holders = new Set();
    for (const { element } of picks) {
      for (let at = up(element); at; at = up(at)) if (heard.has(at)) holders.add(at);
    }
    // A control of the page's own document takes only the room a
    // component's and a frame's controls leave of `most`, however each was
    // found: a page of many wired rows never pushes those out.
    const unheld = picks.filter(({ element }) => !holders.has(element));
    let room = most - unheld.filter(({ element }) => !paged.has(element)).length;
    const chosen = unheld.filter(({ element }) => !paged.has(element) || room-- > 0);
    // A control keeps the number the last snapshot handed it while it
    // still shows the words it was handed out with: a node a page re-drew
    // in place to show something else gets the next number, never handed
    // out before, as does any control new to the page.
    const held = new Map(keep.map(({ n, text }) => [n, text]));
    const used = new Set();
    const shown = chosen.slice(0, most).map(({ element, kind }) => {
      const text = words(element, longest);
      let number = Number(element.getAttribute(MARK));
      if (held.get(number) !== text || used.has(number)) {
        number = next;
        next += 1;
      }
      used.add(number);
      // Written only when it changes: a page's own observers see no
      // attribute set again to what it was.
      if (element.getAttribute(MARK) !== String(number)) element.setAttribute(MARK, String(number));
      return { element, kind, text, number };
    });
    const listed = new Set(shown.map(({ element }) => element));
    for (const element of marked) {
      if (!listed.has(element)) element.removeAttribute(MARK);
    }
    const spots = places(base, shown, longest);
    const found = shown.map(({ element, kind, text, number }) => ({
      n: number,
      kind,
      text,
      ...(element.ownerDocument !== document ? { frame: true } : {}),
      ...(element.ownerDocument === document && !shadowed(element) ? { page: true } : {}),
      ...(spots.get(element) || {}),
    }));
    return { found, next };
  };

  // Whether the last press went where it was aimed: the guard an aim set
  // stops any part of a press that would reach something else, and says
  // whether any of it reached the element (`reached`): a press that went
  // to another site's frame drawn over it reaches no window it can watch.
  const pressed = () => {
    const guard = window[GUARD];
    if (!guard) return { missed: null };
    guard.remove();
    return { missed: guard.missed, reached: guard.reached };
  };

  // One thing done with, or read from, the element marked `number`.
  const act = async (what, { number, field, words: shows, guard, longest, x: atX, y: atY }) => {
    const matches = [];
    const roots = [document];
    let searched = 0;
    while (roots.length && searched < SEARCH) {
      const root = roots.pop();
      for (const element of root.querySelectorAll('*')) {
        searched += 1;
        if (element.shadowRoot) roots.push(element.shadowRoot);
        const framed = inner(element);
        if (framed) roots.push(framed);
        if (element.getAttribute(MARK) === String(number)) matches.push(element);
      }
    }
    if (matches.length !== 1) return { gone: true };
    const element = matches[0];
    // A node the page re-drew in place to show something else (a list that
    // recycles its rows) is no longer the control its ref was handed out
    // for.
    if (typeof shows === 'string' && words(element, longest) !== shows) return { gone: true };
    const holds = (node) => {
      for (let at = node; at; at = up(at)) if (at === element) return true;
      return false;
    };
    // The element on top at (`x`, `y`) of the page's window, inside open
    // shadow roots and frames of the page's own origin.
    const topAt = (x, y) => {
      let local = { x, y };
      let hit = document.elementFromPoint(x, y);
      for (;;) {
        while (hit && hit.shadowRoot) {
          const deeper = hit.shadowRoot.elementFromPoint(local.x, local.y);
          if (!deeper || deeper === hit) break;
          hit = deeper;
        }
        const framed = inner(hit);
        if (!framed) return hit;
        const box = contentBox(hit);
        local = { x: local.x - box.x, y: local.y - box.y };
        const deeper = framed.elementFromPoint(local.x, local.y);
        if (!deeper) return hit;
        hit = deeper;
      }
    };
    // Where a frame's window starts in the window it is drawn in: its
    // content box, inside its border and padding.
    const contentBox = (frame) => {
      const rect = frame.getBoundingClientRect();
      const style = styleOf(frame);
      return {
        x: rect.left + frame.clientLeft + (parseFloat(style.paddingLeft) || 0),
        y: rect.top + frame.clientTop + (parseFloat(style.paddingTop) || 0),
      };
    };
    // The element's own window (a frame's, or the page's), where its
    // window is drawn in the page's, and every window from its own out to
    // the page's.
    const view = element.ownerDocument.defaultView || window;
    const views = [];
    const offset = { x: 0, y: 0 };
    for (let at = view; at; at = at.parent) {
      views.push(at);
      if (at === window || !at.frameElement) break;
    }
    // Whether every frame the element is drawn in is shown: a frame made
    // see-through or hidden (opacity, visibility) still takes a press at
    // its points, which `drawn` and `hidden`, reading the element's own
    // document, never see.
    const framesShown = () => {
      for (let at = view; at && at !== window; at = at.parent) {
        const frame = at.frameElement;
        if (!frame || !frameShown(frame)) return false;
      }
      return true;
    };
    // Whether the element is past an edge of any window it is drawn in,
    // from its own out to the page's: a frame around it, nested in
    // another, can cut it off where its own window and the page's do not.
    const outOfView = () => {
      const whole = element.getBoundingClientRect();
      let rect = { top: whole.top, left: whole.left, bottom: whole.bottom, right: whole.right };
      for (let at = view; at; at = at.parent) {
        if (rect.top < 0 || rect.left < 0 || rect.bottom > at.innerHeight || rect.right > at.innerWidth) {
          return true;
        }
        if (at === window || !at.frameElement) break;
        const box = contentBox(at.frameElement);
        rect = {
          top: rect.top + box.y,
          left: rect.left + box.x,
          bottom: rect.bottom + box.y,
          right: rect.right + box.x,
        };
      }
      return false;
    };
    // Whether `at`, inside the element, is a control of its own: one of
    // `CONTROLS` (though, for text, a field is what a press is meant to
    // reach), or a box with a pointer its parent does not show, as the "×"
    // inside a recent search's row a framework wired, which agent-browser
    // refs by its pointer. A box that only inherits the element's pointer
    // is part of it.
    const ownControl = (at) => {
      if (at.matches && at.matches(CONTROLS)) return !(field && takesText(at));
      const parent = up(at);
      return styleOf(at).cursor === 'pointer' && !(parent && styleOf(parent).cursor === 'pointer');
    };
    // What a press at (`x`, `y`) of the page's window reaches now: the
    // element, or something inside it that is no control of its own (for
    // text, a field); else what is on top there (`cover`) or the control
    // inside it (`nested`). Read after the pointer moved there and before
    // its button goes down, as the move can bring something over it.
    const landing = (x, y) => {
      const hit = topAt(x, y);
      if (!hit || !holds(hit)) return { cover: describe(hit) };
      for (let at = hit; at && at !== element; at = up(at)) {
        if (ownControl(at)) return { nested: describe(at) };
      }
      return { on: true };
    };
    const placeView = () => {
      offset.x = 0;
      offset.y = 0;
      for (const at of views) {
        if (at === window || !at.frameElement) break;
        const box = contentBox(at.frameElement);
        offset.x += box.x;
        offset.y += box.y;
      }
    };
    placeView();
    // Where a press on the element goes: the middle of the largest part the
    // window shows of it, else the first point of a grid over it where what
    // is on top is the element, or something in it that is no control of
    // its own (or, for text, a field). A card holding a control of its own
    // (a button, or a box with a pointer of its own, as a row's "×") is
    // pressed beside it, never on it.
    const SPOTS = [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75], [0.1, 0.5],
      [0.9, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
    // The part of the element its own window shows and the page's window
    // shows too, in the page's window: a frame's element is laid out in
    // the frame, which may be cut off by the page.
    const aimAt = () => {
      const parts = [...element.getClientRects()].map((rect) => {
        const left = Math.max(rect.left, 0, -offset.x) + offset.x;
        const top = Math.max(rect.top, 0, -offset.y) + offset.y;
        const right = Math.min(rect.right, view.innerWidth, innerWidth - offset.x) + offset.x;
        const bottom = Math.min(rect.bottom, view.innerHeight, innerHeight - offset.y) + offset.y;
        return { left, top, right, bottom, area: Math.max(0, right - left) * Math.max(0, bottom - top) };
      }).filter((part) => part.area > 0).sort((one, other) => other.area - one.area);
      if (!parts.length) return { unseen: true };
      let nested = null;
      let covered = null;
      for (const part of parts) {
        for (const [across, down] of SPOTS) {
          const x = part.left + (part.right - part.left) * across;
          const y = part.top + (part.bottom - part.top) * down;
          const hit = topAt(x, y);
          if (!hit || !holds(hit)) {
            if (!covered) covered = { x, y, cover: describe(hit) };
            continue;
          }
          // A field is what a press for text is meant to reach.
          let inner = null;
          for (let at = hit; at && at !== element && !inner; at = up(at)) {
            if (ownControl(at)) inner = at;
          }
          if (!inner) return { x, y };
          if (!nested) nested = inner;
        }
      }
      return nested ? { nested: describe(nested) } : covered;
    };
    // Stops any part of the coming press (a trusted pointer or mouse event,
    // or the click) whose path misses the element: something moved over
    // it, or it moved, between the aim and the press. Every window from the
    // element's own out to the page's watches, since a press lands in one
    // window alone. It goes once the press is read (`pressed`), or after
    // 3 s.
    const arm = () => {
      if (window[GUARD]) window[GUARD].remove();
      const TYPES = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];
      const watch = { missed: null, reached: false, remove: null };
      const check = (event) => {
        if (!event.isTrusted) return;
        if (event.composedPath().includes(element)) {
          watch.reached = true;
          return;
        }
        if (!watch.missed) watch.missed = describe(event.composedPath()[0] || event.target);
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      // Every window of the page's own origin watches, not only the
      // element's own and those around it: a frame beside it that comes
      // over it is another window. Another site's frame cannot be watched;
      // a press that went there reaches nothing here (`reached`).
      const watched = [];
      const gather = (at) => {
        if (watched.length >= 64 || watched.includes(at)) return;
        try {
          if (!at.document) return;
        } catch (error) {
          return;
        }
        watched.push(at);
        for (let index = 0; index < at.frames.length; index += 1) gather(at.frames[index]);
      };
      gather(window);
      for (const at of views) if (!watched.includes(at)) watched.push(at);
      // A frame whose page went to another site meanwhile refuses its
      // window's listeners: each window is tried apart, the page's own
      // first, so nothing of the guard outlives it there.
      const each = (fn) => {
        for (const at of watched) {
          for (const type of TYPES) {
            try {
              fn(at, type);
            } catch (error) {
              // Another site's window now: it took no listener of ours.
            }
          }
        }
      };
      const timer = setTimeout(() => watch.remove(), 3000);
      watch.remove = () => {
        if (window[GUARD] === watch) delete window[GUARD];
        clearTimeout(timer);
        each((at, type) => at.removeEventListener(type, check, true));
      };
      window[GUARD] = watch;
      each((at, type) => at.addEventListener(type, check, true));
    };
    // What holds the keyboard focus, inside open shadow roots and frames
    // of the page's own origin.
    const focused = () => {
      let at = document.activeElement;
      for (;;) {
        while (at && at.shadowRoot && at.shadowRoot.activeElement) at = at.shadowRoot.activeElement;
        const framed = inner(at);
        if (!framed || !framed.activeElement) break;
        at = framed.activeElement;
      }
      if (!at) return null;
      const doc = at.ownerDocument;
      return at === doc.body || at === doc.documentElement ? null : at;
    };
    const where = (at) => ({ inside: Boolean(at) && holds(at), on: at ? at.localName : 'nothing' });
    const TEXT_TYPES = ['text', 'search', 'email', 'tel', 'url', 'number', 'password'];
    const takesText = (at) => {
      if (at.localName === 'textarea') return !at.readOnly && !at.disabled;
      if (at.localName === 'input') {
        return TEXT_TYPES.includes((at.getAttribute('type') || 'text').toLowerCase())
          && !at.readOnly && !at.disabled;
      }
      return at.isContentEditable === true;
    };
    switch (what) {
      case 'aim': {
        if (!drawn(element) || hidden(element) || !framesShown()) return { unseen: true };
        if (outOfView()) {
          element.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        }
        // What a scroll sets off (a sticky header, rows loading, a slide)
        // runs first: a press goes only where the element has held still
        // for two frames.
        let still = false;
        for (let tries = 0; tries < 4 && !still; tries += 1) {
          const before = element.getBoundingClientRect();
          await frames();
          const after = element.getBoundingClientRect();
          still = ['left', 'top', 'width', 'height']
            .every((side) => Math.abs(before[side] - after[side]) <= 1);
        }
        if (!still) return { moving: true };
        if (!drawn(element) || hidden(element) || !framesShown()) return { unseen: true };
        // Where its window is in the page's, now that it holds still: a
        // scroll moves a frame in the page.
        placeView();
        const spot = aimAt();
        if (spot.unseen || spot.nested || spot.cover !== undefined) return spot;
        // Whether it takes text, or holds something that does.
        let takes = false;
        if (field) {
          const stack = [element];
          for (let walked = 0; stack.length && !takes && walked < BUDGET; walked += 1) {
            const at = stack.pop();
            takes = takesText(at);
            const children = kids(at);
            for (let index = children.length - 1; index >= 0; index -= 1) stack.push(children[index]);
          }
        }
        if (guard && (takes || !field)) arm();
        return { x: spot.x, y: spot.y, field: takes };
      }
      case 'focus':
        element.focus();
        return where(focused());
      case 'end':
      case 'select': {
        // The press settles first: a popup that takes the focus a frame
        // later holds it when it is checked.
        await frames();
        // The field the press focused, with its caret put after what it
        // holds (`end`, to type) or all it holds selected (`select`, to
        // replace it).
        const at = focused();
        const place = where(at);
        if (!place.inside) return place;
        if (!takesText(at)) return { ...place, takes: false };
        let caret = true;
        if (at.localName === 'input' || at.localName === 'textarea') {
          if (what === 'select') {
            at.select();
          } else {
            try {
              at.setSelectionRange(at.value.length, at.value.length);
            } catch (error) {
              // A field with no caret to set (`email`, `number`): the End
              // key puts it after what the field holds.
              caret = false;
            }
          }
        } else {
          let region = at;
          while (up(region) && up(region).isContentEditable) region = up(region);
          const range = at.ownerDocument.createRange();
          range.selectNodeContents(region);
          if (what === 'end') range.collapse(false);
          const selection = (at.ownerDocument.defaultView || window).getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        return { ...place, takes: true, caret };
      }
      case 'text':
        return { text: element.innerText || squash(drawnText(element, 100000)) };
      case 'visible':
        return { visible: drawn(element) && !hidden(element) && framesShown() };
      case 'here':
        if (!drawn(element) || hidden(element) || !framesShown()) return { cover: 'nothing' };
        return landing(atX, atY);
      default:
        return { gone: true };
    }
  };

  if (op === 'find') return find(options);
  if (op === 'pressed') return pressed();
  return act(op, options);
})
