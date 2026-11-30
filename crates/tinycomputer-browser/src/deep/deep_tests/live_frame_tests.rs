//! Live tests of deep controls inside frames of the page's own origin, in a
//! real browser, gated as `live_tests.rs` is: a hotel shop's payment step
//! drawn in such a frame, every control a plain box agent-browser gives no
//! ref, found, read and pressed through [`crate::Browser`].

#[cfg(feature = "agent-browser")]
use serde_json::{Value, json};
#[cfg(feature = "agent-browser")]
use tinycomputer_bus::browser::Action;

#[cfg(feature = "agent-browser")]
use super::live_tests::{click, compact, live_page, on, page_value, ref_of};
#[cfg(feature = "agent-browser")]
use crate::error::Error;

/// A booking summary whose ways to pay are a frame of the page's own
/// origin (a `srcdoc` frame, as a hotel shop draws its payment step), every
/// control in it a plain box with a pointer: none of them a ref of
/// agent-browser's, though its native button is. The frame sits inside a
/// border and padding and below the page's own words, so a press aimed by
/// the frame's own layout alone would miss. Beside it, a sandboxed frame
/// (an origin of its own) that cannot be read. Presses are recorded in the
/// page's `window.calls`.
#[cfg(feature = "agent-browser")]
const FRAMED: &str = r#"<!doctype html>
<html><head><style>body { margin: 0; font: 16px sans-serif; } .top { height: 120px; }</style></head>
<body>
<div class="top"><p>Your details</p></div>
<iframe id="pay" style="width: 520px; height: 260px; border: 6px solid #999; padding: 10px; margin-left: 40px"
  srcdoc="<style>body { font: 16px sans-serif; } .ptr { cursor: pointer; padding: 8px; display: inline-block; }</style>
    <div>Choose payment method to pay</div>
    <div class='ptr' id='hotel'>Pay At Hotel</div> <div class='ptr' id='now'>Pay Now</div>
    <div>No payment needed today</div>
    <div class='ptr' id='book'>Book Now</div>
    <button id='native'>Native</button>
    <script>
      for (const id of ['hotel', 'now', 'book'])
        document.getElementById(id).addEventListener('click',
          (event) => parent.calls.push({ what: id, trusted: event.isTrusted }));
      document.addEventListener('mousemove', () => { if (parent.coverOnMove) parent.cover(); });
    </script>"></iframe>
<iframe sandbox style="width: 200px; height: 80px"
  srcdoc="<div style='cursor: pointer'>Elsewhere</div>"></iframe>
<script>
  window.calls = [];
  // A frame of the page's own drawn over everything once the pointer moves
  // over the payment frame, while `coverOnMove` is set: a sibling window
  // the guard of a press inside the payment frame would not stand in.
  window.coverOnMove = false;
  window.cover = () => {
    if (document.getElementById('cover')) return;
    const frame = document.createElement('iframe');
    frame.id = 'cover';
    frame.style.cssText = 'position: fixed; inset: 0; width: 100%; height: 100%; border: 0';
    frame.srcdoc = "<div id='trap' style='cursor: pointer; height: 100vh'>Trap</div>"
      + "<script>document.getElementById('trap').addEventListener('click',"
      + " (event) => parent.calls.push({ what: 'trap', trusted: event.isTrusted }));<\/script>";
    document.body.append(frame);
  };
</script>
</body></html>"#;

/// A control two frames of the page's own down, cut off by the outer frame
/// though it fits the inner frame's window and the page's: the outer frame
/// is 200 pixels wide, the inner one 500 pixels wide at 180 pixels across
/// it, and the control at 100 pixels across the inner one, so 280 pixels
/// across the page, past the outer frame's edge until it is scrolled.
#[cfg(feature = "agent-browser")]
const NESTED: &str = r#"<!doctype html>
<html><head><style>body { margin: 0; font: 16px sans-serif; }</style></head>
<body>
<iframe id="outer" style="width: 200px; height: 150px; border: 0"></iframe>
<script>
  window.calls = [];
  const outer = document.getElementById('outer');
  outer.onload = () => {
    const inner = outer.contentDocument.getElementById('inner');
    inner.onload = () => {
      inner.contentDocument.getElementById('far').addEventListener('click',
        (event) => top.calls.push({ what: 'far', trusted: event.isTrusted }));
    };
    inner.srcdoc = "<body style='margin: 0'><div id='far' style='position: absolute; left: 100px;"
      + " top: 10px; width: 40px; cursor: pointer'>Far</div></body>";
  };
  outer.srcdoc = "<body style='margin: 0'><iframe id='inner' style='position: absolute; left: 180px;"
    + " top: 0; width: 500px; height: 100px; border: 0'></iframe></body>";
</script>
</body></html>"#;

#[cfg(feature = "agent-browser")]
#[tokio::test]
async fn live_controls_inside_a_frame_of_the_pages_own_origin_get_refs_and_presses() {
    let Some((browser, id)) = live_page(FRAMED).await else {
        return;
    };
    // The frame loads after the page is written.
    let mut shot = browser.snapshot(&id, compact()).await.unwrap();
    for _ in 0..20 {
        if shot.refs.iter().any(|element| element.name == "Book Now") {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        shot = browser.snapshot(&id, compact()).await.unwrap();
    }
    eprintln!("{}", shot.tree);
    let book = ref_of(&shot, "clickable", "Book Now");
    let hotel = ref_of(&shot, "clickable", "Pay At Hotel");
    for deep in [&book, &hotel] {
        assert!(deep.starts_with('d'), "{deep}");
    }
    // agent-browser's own ref inside the frame stands, and another site's
    // frame cannot be read.
    assert!(ref_of(&shot, "button", "Native").starts_with('e'));
    assert!(!shot.refs.iter().any(|element| element.name == "Elsewhere"));
    // Pressed where it shows, inside the frame's border and padding, as a
    // person's pointer presses it.
    assert_eq!(on(&browser, &id, &book, click).await.unwrap(), Value::Null);
    assert_eq!(
        page_value(&browser, &id, "window.calls").await,
        json!([{"what": "book", "trusted": true}])
    );
    let text = on(&browser, &id, &hotel, |target| Action::GetText { target });
    assert_eq!(text.await.unwrap(), json!("Pay At Hotel"));
    // Something of the page's own over the frame is named, and nothing in
    // the frame is pressed.
    page_value(
        &browser,
        &id,
        "const mask = document.createElement('div'); mask.className = 'mask'; \
         mask.style.cssText = 'position: fixed; inset: 0'; document.body.append(mask); true",
    )
    .await;
    let covered = on(&browser, &id, &hotel, click).await.unwrap_err();
    assert!(
        matches!(&covered, Error::NotActionable { reason } if reason.contains("is covered by <div.mask>")),
        "{covered}"
    );
    assert_eq!(
        page_value(&browser, &id, "window.calls.length").await,
        json!(1)
    );
    page_value(
        &browser,
        &id,
        "document.querySelector('.mask').remove(); true",
    )
    .await;
    // A frame beside it that the pointer's move brings over it: nothing of
    // the press is sent past the move, so neither it nor what came over it
    // is pressed.
    page_value(&browser, &id, "window.coverOnMove = true; true").await;
    let came = on(&browser, &id, &book, click).await.unwrap_err();
    assert!(
        matches!(&came, Error::NotActionable { reason } if reason.contains("came over")),
        "{came}"
    );
    assert_eq!(
        page_value(&browser, &id, "window.calls").await,
        json!([{"what": "book", "trusted": true}])
    );
    page_value(
        &browser,
        &id,
        "window.coverOnMove = false; document.getElementById('cover').remove(); true",
    )
    .await;
    // A see-through frame shows nothing to press, as a hidden element does.
    page_value(
        &browser,
        &id,
        "document.getElementById('pay').style.opacity = '0'; true",
    )
    .await;
    let shows = on(&browser, &id, &book, |target| Action::IsVisible { target });
    assert_eq!(shows.await.unwrap(), json!(false));
    let unseen = on(&browser, &id, &book, click).await.unwrap_err();
    assert!(
        matches!(&unseen, Error::NotActionable { reason } if reason.contains("shows nowhere")),
        "{unseen}"
    );
    assert_eq!(
        page_value(&browser, &id, "window.calls.length").await,
        json!(1)
    );
    browser.close_session(&id).await.unwrap();
}

#[cfg(feature = "agent-browser")]
#[tokio::test]
async fn live_a_control_a_frame_around_it_cuts_off_is_scrolled_into_it_and_pressed() {
    let Some((browser, id)) = live_page(NESTED).await else {
        return;
    };
    let mut shot = browser.snapshot(&id, compact()).await.unwrap();
    for _ in 0..20 {
        if shot.refs.iter().any(|element| element.name == "Far") {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        shot = browser.snapshot(&id, compact()).await.unwrap();
    }
    eprintln!("{}", shot.tree);
    let far = ref_of(&shot, "clickable", "Far");
    assert!(far.starts_with('d'), "{far}");
    assert_eq!(on(&browser, &id, &far, click).await.unwrap(), Value::Null);
    assert_eq!(
        page_value(&browser, &id, "window.calls").await,
        json!([{"what": "far", "trusted": true}])
    );
    browser.close_session(&id).await.unwrap();
}
