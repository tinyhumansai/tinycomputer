//! Live tests of controls a framework's listener alone makes, in a real
//! browser, gated as `live_tests.rs` is: a hotel shop's place suggestions,
//! plain boxes in the page's own document with no pointer, no role and no
//! tab stop, whose press Preact wired, found, placed on their words' lines
//! and pressed through [`crate::Browser`]; and what else frameworks wire
//! that is no control.

#[cfg(feature = "agent-browser")]
use serde_json::{Value, json};
#[cfg(feature = "agent-browser")]
use tinycomputer_bus::browser::{Snapshot, SnapshotRequest};

#[cfg(feature = "agent-browser")]
use super::live_tests::{click, compact, live_page, on, page_value, ref_of};

/// A search box whose place suggestions are rows with no pointer, wired to
/// a click or a pointer button the way each framework records it on the
/// element: Preact's `l` (both forms of its keys), React's props, Vue's
/// invokers, and Svelte's delegated handler. Every press is recorded in
/// `window.calls`, with whether it was trusted. Beside them, what must not
/// become a control: the page wired as a whole to a click (React, to close
/// a menu), the list wired as a whole around its rows (Preact), a row
/// Preact unwired, a row wired by `addEventListener` alone (nothing a page
/// script can read), rows only a touch runs, a pointer row agent-browser
/// refs itself, a long panel wired to stop a press going further, and boxes
/// wired around controls agent-browser has with no words of their own (a
/// date box around its pointer dates, a row around a button shown again
/// inside a hidden part). A room and a recent search, which show words of
/// their own beside the button or the "×" they hold, are controls too,
/// pressed beside it.
#[cfg(feature = "agent-browser")]
const SUGGESTIONS: &str = r#"<!doctype html>
<html><head><style>
  body { margin: 0; font: 16px sans-serif; }
  .row { padding: 6px 10px; width: 360px; }
  .ptr { cursor: pointer; }
</style></head>
<body>
<div id="app">
  <input id="place" placeholder="Where to?" value="Indore">
  <div id="list">
    <div class="row" id="indore"><span>Indore,</span> <span>Madhya Pradesh, India</span></div>
    <div class="row" id="vijay">Vijay Nagar, Indore, Madhya Pradesh</div>
    <div class="row" id="station">Indore Railway Station</div>
    <div class="row" id="palasia">Palasia, Indore</div>
    <div class="row" id="old">Old Palasia, Indore</div>
    <div class="row" id="unwired">Rajwada, Indore</div>
    <div class="row" id="bare">Bhawarkua, Indore</div>
    <div class="row ptr" id="nearby">Nearby</div>
  </div>
  <div id="pair"><div id="goa">Goa</div><div id="pune">Pune</div></div>
  <div id="ooty">Ooty</div>
  <div id="kota">Kota</div>
  <div id="rewa">Rewa</div>
  <div id="bhopal">Bhopal</div>
  <div id="ujjain">Ujjain</div>
  <div id="dewas">Dewas <button style="display: none">Go</button></div>
  <div id="ratlam">Ratlam <button style="visibility: hidden">Go</button></div>
  <div id="sagar"><span style="visibility: hidden">closed <button style="visibility: visible">Book</button></span></div>
  <ul class="ptr" id="cities"><li id="mumbai"><span>Mumbai,</span> <span>Maharashtra</span></li></ul>
  <x-pick id="host"></x-pick>
  <div id="hero" style="height: 80vh">Welcome</div>
  <div id="grid">Grid</div>
  <div id="dates"><span class="ptr">Wed, 2 Dec</span> - <span class="ptr">Thu, 3 Dec</span></div>
  <div id="room">Classic room <button id="select">Select</button></div>
  <div><div id="recent" style="display: inline-block">Indore <span class="ptr" id="remove" style="display: inline-block; padding: 0 30px">×</span> 2 Dec</div></div>
  <div id="panel">Our hotels are clean, our staff helpful, and every stay is
    checked by people who care about the small things: fresh towels, a quiet
    room, hot water in the morning, a fair price at check out, and a team you
    can call at any hour of the day or night when something is not right.</div>
</div>
<script>
  window.calls = [];
  const record = (what) => (event) => calls.push({ what, trusted: event.isTrusted });
  const byId = (id) => document.getElementById(id);
  // Preact keeps an element's listeners on it as `l`: `click`, or with the
  // capture flag, `clickfalse`.
  const preact = (id, key) => {
    const row = byId(id);
    const handler = record(id);
    row.l = { [key]: handler };
    row.addEventListener('click', handler);
  };
  preact('indore', 'click');
  preact('vijay', 'clickfalse');
  // React keeps each element's props under a key of its own.
  const react = (element, handler) => {
    element.__reactFiber$x7k2 = {};
    element.__reactProps$x7k2 = { onClick: handler, className: element.className };
  };
  react(byId('station'), record('station'));
  byId('station').addEventListener('click', record('station'));
  // Vue keeps its invokers as `_vei`.
  const invoker = record('palasia');
  invoker.value = invoker;
  byId('palasia')._vei = { onClick: invoker };
  byId('palasia').addEventListener('click', invoker);
  // Svelte and Solid delegate from the root and keep the handler on the
  // element.
  byId('old').__click = record('old');
  byId('ooty').$$click = record('ooty');
  document.addEventListener('click', (event) => {
    for (let at = event.target; at; at = at.parentElement) {
      const handler = at.__click || at.$$click;
      if (handler) { handler(event); return; }
    }
  });
  // React before 17, and Preact with its names kept, around a pair wired
  // as a whole by Preact: the pair gives way to its rows.
  byId('goa').__reactEventHandlers$q1 = { onClick: record('goa') };
  byId('goa').addEventListener('click', record('goa'));
  byId('pune')._listeners = { clickfalse: record('pune') };
  byId('pune').addEventListener('click', record('pune'));
  byId('pair').l = { click: () => {} };
  // A touch's handler alone, Preact's (its name's case kept, as a desktop's
  // element has no touch property) and React's: a press sends the mouse's
  // events, never a touch's, so neither row is a control.
  byId('kota').l = { TouchStartfalse: record('kota') };
  byId('kota').addEventListener('touchstart', record('kota'));
  byId('rewa').__reactProps$x7k2 = { onTouchStart: record('rewa') };
  byId('rewa').addEventListener('touchstart', record('rewa'));
  // A pointer button going down: a press runs it.
  const down = record('bhopal');
  byId('bhopal').l = { pointerdown: down };
  byId('bhopal').addEventListener('pointerdown', down);
  // Newer Vue keeps its invokers under a symbol named `_vei`.
  const vue = record('ujjain');
  vue.value = vue;
  byId('ujjain')[Symbol('_vei')] = { onClick: vue };
  byId('ujjain').addEventListener('click', vue);
  // Rows holding a hidden button, gone (`display: none`) or invisible
  // (`visibility: hidden`): the button replaces nothing. But a button shown
  // again (`visibility: visible`) inside a hidden part is the control, and
  // the row around it, with no words of its own, only wraps it.
  byId('dewas').l = { click: record('dewas') };
  byId('dewas').addEventListener('click', record('dewas'));
  byId('ratlam').l = { click: record('ratlam') };
  byId('ratlam').addEventListener('click', record('ratlam'));
  byId('sagar').l = { click: () => {} };
  // A row whose pointer its list draws: the list is agent-browser's, the
  // row React's, and its words' pieces only inherit the pointer.
  react(byId('mumbai'), record('mumbai'));
  byId('mumbai').addEventListener('click', record('mumbai'));
  // A component wired as a whole around the button its shadow root holds.
  customElements.define('x-pick', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = '<button>Pick</button>';
    }
  });
  react(byId('host'), () => {});
  // Wired boxes too big to be a control: over half the window, and around
  // more elements than a control holds.
  react(byId('hero'), () => {});
  for (let index = 0; index < 301; index += 1) byId('grid').append(document.createElement('i'));
  react(byId('grid'), () => {});
  // Unwired by Preact: its slot is left empty.
  byId('unwired').l = { click: undefined };
  // A listener alone: nothing a page script can read.
  byId('bare').addEventListener('click', record('bare'));
  byId('nearby').addEventListener('click', record('nearby'));
  // Wired as a whole: the list around its rows, the page, and a panel
  // whose handler only stops a press going further.
  byId('list').l = { click: () => {} };
  react(byId('app'), () => {});
  react(byId('panel'), (event) => event.stopPropagation());
  // Wired around controls agent-browser has, with no words of its own
  // beside them: the dates' pointers. A room and a recent search show words
  // of their own beside the button or the "×" they hold, so each is a
  // control too, pressed beside it, though the "×" sits in the recent
  // search's middle: a press on the button or the "×" goes no further.
  react(byId('dates'), () => {});
  byId('room').l = { click: record('room') };
  byId('room').addEventListener('click', record('room'));
  byId('recent').l = { click: record('recent') };
  byId('recent').addEventListener('click', record('recent'));
  for (const id of ['select', 'remove']) {
    byId(id).addEventListener('click', (event) => {
      event.stopPropagation();
      record(id)(event);
    });
  }
</script>
</body></html>"#;

#[cfg(feature = "agent-browser")]
#[tokio::test]
async fn live_rows_a_framework_wired_to_a_press_get_refs_and_presses() {
    let Some((browser, id)) = live_page(SUGGESTIONS).await else {
        return;
    };
    let shot = browser.snapshot(&id, compact()).await.unwrap();
    eprintln!("{}", shot.tree);
    let rows = [
        ("Indore, Madhya Pradesh, India", "indore"),
        ("Vijay Nagar, Indore, Madhya Pradesh", "vijay"),
        ("Indore Railway Station", "station"),
        ("Palasia, Indore", "palasia"),
        ("Old Palasia, Indore", "old"),
        ("Goa", "goa"),
        ("Pune", "pune"),
        ("Ooty", "ooty"),
        ("Bhopal", "bhopal"),
        ("Ujjain", "ujjain"),
        ("Dewas", "dewas"),
        ("Ratlam", "ratlam"),
        ("Mumbai, Maharashtra", "mumbai"),
        ("Classic room Select", "room"),
        ("Indore × 2 Dec", "recent"),
    ];
    for (words, _) in rows {
        let row = ref_of(&shot, "clickable", words);
        assert!(row.starts_with('d'), "{words}: {row}");
    }
    // A compact snapshot drops the rows' text lines, so they are listed in
    // the page's group after the tree; read in full, each goes on the line
    // showing its words, and keeps its number. A row holding a control of
    // its own (the room's button, the recent search's "×") shows its words
    // over that control's line and its own, so it stays in the group.
    assert!(
        shot.tree
            .contains("- group \"Controls found by their click handlers\""),
        "{}",
        shot.tree
    );
    let full = browser
        .snapshot(&id, SnapshotRequest::default())
        .await
        .unwrap();
    eprintln!("{}", full.tree);
    let group = full
        .tree
        .find("- group \"Controls found by their click handlers\"")
        .map_or("", |at| &full.tree[at..]);
    for (words, _) in rows {
        let holds = words.ends_with("Select") || words.contains('×');
        assert_eq!(
            group.contains(&format!("\"{words}\"")),
            holds,
            "{words}: {}",
            full.tree
        );
        assert_eq!(
            ref_of(&full, "clickable", words),
            ref_of(&shot, "clickable", words)
        );
    }
    no_control_gets_a_ref(&shot, rows.len());
    // The recent search's "×" is what its middle shows, where a press is
    // aimed first.
    let middle = page_value(
        &browser,
        &id,
        "(() => { const row = document.getElementById('recent'); row.scrollIntoView({ block: 'center' }); \
         const box = row.getBoundingClientRect(); \
         return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2).id; })()",
    );
    assert_eq!(middle.await, json!("remove"));
    // Each is pressed as a person's pointer presses it, reaching its own
    // handler, whichever framework wired it.
    for (words, what) in rows {
        let row = ref_of(&shot, "clickable", words);
        assert_eq!(on(&browser, &id, &row, click).await.unwrap(), Value::Null);
        let last = page_value(&browser, &id, "window.calls[window.calls.length - 1]").await;
        assert_eq!(last, json!({"what": what, "trusted": true}), "{words}");
    }
    browser.close_session(&id).await.unwrap();
}

/// In a snapshot of [`SUGGESTIONS`], what is no control gets no ref, and
/// the `d` refs are the `controls` rows' alone: the page, the list and the
/// pair wired as a whole, the long panel, the boxes around controls
/// agent-browser has with no words of their own (the component around its
/// button, and the row around a button shown again inside a hidden part,
/// too), the boxes too big to be a control, the row Preact unwired, the row
/// a listener alone wires, and the rows only a touch runs. The pointer row,
/// the list of cities, and the component's and the shown-again buttons are
/// agent-browser's own.
#[cfg(feature = "agent-browser")]
fn no_control_gets_a_ref(shot: &Snapshot, controls: usize) {
    for words in [
        "Rajwada, Indore",
        "Bhawarkua, Indore",
        "Welcome",
        "Grid",
        "Goa Pune",
        "Kota",
        "Rewa",
    ] {
        assert!(
            !shot.refs.iter().any(|element| element.name == words),
            "{words}"
        );
    }
    let deep: Vec<&str> = shot
        .refs
        .iter()
        .filter(|element| element.id.starts_with('d'))
        .map(|element| element.name.as_str())
        .collect();
    assert_eq!(deep.len(), controls, "{deep:?}");
    for name in &deep {
        assert!(
            !name.contains("Our hotels") && *name != "Nearby" && *name != "Book",
            "{name}"
        );
    }
    assert!(ref_of(shot, "button", "Pick").starts_with('e'));
    assert!(ref_of(shot, "button", "Book").starts_with('e'));
}

/// Many rows a framework wired, then two components: one whose control is a
/// plain pointer `span` in its shadow root, and one whose control Svelte
/// wired alone. The rows take only the room the components' controls leave,
/// so both are listed whatever comes before them, however each was found.
#[cfg(feature = "agent-browser")]
const CROWD: &str = r#"<!doctype html>
<html><head><style>body { margin: 0; font: 12px sans-serif; } .row { padding: 1px; }</style></head>
<body>
<div id="rows"></div>
<x-login></x-login>
<x-join></x-join>
<script>
  for (let index = 1; index <= 45; index += 1) {
    const row = document.createElement('div');
    row.className = 'row';
    row.textContent = `Row ${index}`;
    row.__reactProps$z9 = { onClick: () => {} };
    document.getElementById('rows').append(row);
  }
  customElements.define('x-login', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = '<span style="cursor: pointer">Log in</span>';
    }
  });
  customElements.define('x-join', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML = '<span>Sign up</span>';
      this.shadowRoot.querySelector('span').__click = () => {};
    }
  });
</script>
</body></html>"#;

#[cfg(feature = "agent-browser")]
#[tokio::test]
async fn live_wired_rows_never_crowd_out_a_components_controls() {
    let Some((browser, id)) = live_page(CROWD).await else {
        return;
    };
    let shot = browser.snapshot(&id, compact()).await.unwrap();
    let deep: Vec<&str> = shot
        .refs
        .iter()
        .filter(|element| element.id.starts_with('d'))
        .map(|element| element.name.as_str())
        .collect();
    assert!(ref_of(&shot, "clickable", "Log in").starts_with('d'));
    assert!(ref_of(&shot, "clickable", "Sign up").starts_with('d'));
    assert_eq!(deep.len(), 40, "{deep:?}");
    assert_eq!(
        deep.iter().filter(|name| name.starts_with("Row ")).count(),
        38
    );
    browser.close_session(&id).await.unwrap();
}

/// Forty cards, each a row a framework wired inside two boxes it wired too
/// (React), none of them with a pointer. The boxes give way to the rows
/// they hold, and take none of the room while they do, so every row is
/// listed and no box is.
#[cfg(feature = "agent-browser")]
const NESTED: &str = r#"<!doctype html>
<html><head><style>body { margin: 0; font: 12px sans-serif; } .card { padding: 1px; }</style></head>
<body>
<div id="cards"></div>
<script>
  for (let index = 1; index <= 40; index += 1) {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `<div class="box"><div class="row">Row ${index}</div></div>`;
    for (const wired of [card, card.firstChild, card.firstChild.firstChild]) {
      wired.__reactProps$n4 = { onClick: () => {} };
    }
    document.getElementById('cards').append(card);
  }
</script>
</body></html>"#;

#[cfg(feature = "agent-browser")]
#[tokio::test]
async fn live_boxes_wired_around_wired_rows_take_none_of_the_room() {
    let Some((browser, id)) = live_page(NESTED).await else {
        return;
    };
    let shot = browser.snapshot(&id, compact()).await.unwrap();
    let deep: Vec<&str> = shot
        .refs
        .iter()
        .filter(|element| element.id.starts_with('d'))
        .map(|element| element.name.as_str())
        .collect();
    let rows: Vec<String> = (1..=40).map(|index| format!("Row {index}")).collect();
    assert_eq!(deep, rows, "{deep:?}");
    browser.close_session(&id).await.unwrap();
}
