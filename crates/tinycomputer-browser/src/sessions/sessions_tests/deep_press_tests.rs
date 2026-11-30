//! Tests for how a deep control's press goes over a scripted engine: the
//! pointer moved to the aimed point, what a press there reaches read again
//! before its button goes down, and the guard's word on where it went.

use serde_json::{Value, json};
use tinycomputer_bus::browser::{Action, SnapshotRequest, Target};

use super::deep_page::{click, mouse, ops, options, page, shown};
use super::open;
use crate::error::Error;

/// A page like [`shown`] whose `here` answers `here`.
fn reaching(here: Value) -> crate::fake::Fake {
    page(move |op| match op {
        "here" => here.clone(),
        other => shown(other),
    })
}

#[tokio::test]
async fn the_press_is_checked_once_the_pointer_moved_and_goes_only_onto_the_element() {
    let fake = page(shown);
    let (browser, id) = open(&fake, "deep-here").await;
    browser
        .snapshot(&id, SnapshotRequest::default())
        .await
        .unwrap();
    browser.perform(&id, click("d1")).await.unwrap();
    // Moved, checked there with the words its ref was handed out with,
    // then pressed and released at the same point.
    let here = &options(&fake, "here")[0];
    assert_eq!(
        (&here["x"], &here["y"], &here["words"], &here["field"]),
        (&json!(40.0), &json!(12.0), &json!("LOG IN"), &json!(false))
    );
    assert_eq!(
        mouse(&fake),
        [
            ("mouseMoved".to_owned(), 40.0, 12.0),
            ("mousePressed".to_owned(), 40.0, 12.0),
            ("mouseReleased".to_owned(), 40.0, 12.0),
        ]
    );
}

#[tokio::test]
async fn something_the_move_brings_over_it_stops_the_press_before_the_button_goes_down() {
    for (here, says) in [
        (
            json!({"cover": "iframe#cover"}),
            "<iframe#cover> came over @d1 as the pointer moved there, so it was not pressed; take a fresh snapshot and retry",
        ),
        (
            json!({"nested": "button#info"}),
            "@d1 showed another control (<button#info>) where it was aimed once the pointer moved there, so it was not pressed; take a fresh snapshot and retry",
        ),
    ] {
        let fake = reaching(here);
        let (browser, id) = open(&fake, "deep-came-over").await;
        browser
            .snapshot(&id, SnapshotRequest::default())
            .await
            .unwrap();
        let refused = browser.perform(&id, click("d1")).await.unwrap_err();
        assert!(
            matches!(&refused, Error::NotActionable { reason } if reason == says),
            "{refused}"
        );
        // Only the move went; the guard the aim armed was taken down.
        assert_eq!(mouse(&fake), [("mouseMoved".to_owned(), 40.0, 12.0)]);
        assert_eq!(ops(&fake), ["find", "aim", "here", "pressed"]);
    }
}

#[tokio::test]
async fn an_element_gone_once_the_pointer_moved_is_a_stale_ref_and_is_not_pressed() {
    let fake = reaching(json!({"gone": true}));
    let (browser, id) = open(&fake, "deep-gone-on-move").await;
    browser
        .snapshot(&id, SnapshotRequest::default())
        .await
        .unwrap();
    let typed = Action::Type {
        target: Some(Target::reference("d1")),
        text: "x".to_owned(),
        delay_ms: None,
    };
    let refused = browser.perform(&id, typed).await.unwrap_err();
    assert!(
        matches!(&refused, Error::StaleRef { reference } if reference == "d1"),
        "{refused}"
    );
    assert_eq!(mouse(&fake), [("mouseMoved".to_owned(), 40.0, 12.0)]);
    assert!(
        !fake.actions().iter().any(|action| action == "keyboard"),
        "no text was sent"
    );
}

#[tokio::test]
async fn a_guarded_press_that_reached_no_part_of_the_element_is_refused() {
    let fake = page(|op| match op {
        "pressed" => json!({"missed": null, "reached": false}),
        other => shown(other),
    });
    let (browser, id) = open(&fake, "deep-unreached").await;
    browser
        .snapshot(&id, SnapshotRequest::default())
        .await
        .unwrap();
    let refused = browser.perform(&id, click("d1")).await.unwrap_err();
    assert!(
        matches!(&refused, Error::NotActionable { reason }
            if reason.starts_with("the press on @d1 reached no part of it")),
        "{refused}"
    );
    // A guard read with nothing to say (no guard was left: the press led to
    // another page) is a press that went.
    let left = page(|op| match op {
        "pressed" => json!({"missed": null}),
        other => shown(other),
    });
    let (browser, id) = open(&left, "deep-left-page").await;
    browser
        .snapshot(&id, SnapshotRequest::default())
        .await
        .unwrap();
    browser.perform(&id, click("d1")).await.unwrap();
}
