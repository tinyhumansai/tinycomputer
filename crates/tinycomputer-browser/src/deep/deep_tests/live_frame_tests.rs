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
    </script>"></iframe>
<iframe sandbox style="width: 200px; height: 80px"
  srcdoc="<div style='cursor: pointer'>Elsewhere</div>"></iframe>
<script>window.calls = [];</script>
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
    browser.close_session(&id).await.unwrap();
}
