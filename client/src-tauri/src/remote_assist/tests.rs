use super::is_blocked_remote_shortcut;

#[test]
fn blocks_critical_system_shortcuts() {
    assert!(is_blocked_remote_shortcut(
        "F4", "F4", false, true, false, false
    ));
    assert!(is_blocked_remote_shortcut(
        "r", "KeyR", false, false, false, true
    ));
    assert!(is_blocked_remote_shortcut(
        "X", "KeyX", false, false, false, true
    ));
    assert!(is_blocked_remote_shortcut(
        "l", "KeyL", false, false, false, true
    ));
    assert!(is_blocked_remote_shortcut(
        "Escape", "Escape", true, false, true, false
    ));
    assert!(is_blocked_remote_shortcut(
        "Delete", "Delete", true, true, false, false
    ));
}

#[test]
fn allows_regular_editing_shortcuts() {
    assert!(!is_blocked_remote_shortcut(
        "c", "KeyC", true, false, false, false
    ));
    assert!(!is_blocked_remote_shortcut(
        "v", "KeyV", true, false, false, false
    ));
    assert!(!is_blocked_remote_shortcut(
        "Tab", "Tab", false, true, false, false
    ));
    assert!(!is_blocked_remote_shortcut(
        "a", "KeyA", false, false, false, false
    ));
}
