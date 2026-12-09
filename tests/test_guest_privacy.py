"""Tests statiques de non-régression pour le mode visiteur web.
Ces contrôles ne remplacent pas des tests navigateur et serveur.
"""
from pathlib import Path
import re
import unittest

SITE = Path(__file__).resolve().parents[1] / "index.html"
source = SITE.read_text(encoding="utf-8")


class GuestPrivacyTests(unittest.TestCase):
    def test_guest_scope_excludes_android(self):
        self.assertIn('const nativeVoice = navigator.userAgent.includes("MiaNativeVoice/1");', source)
        self.assertIn('const liveVoice = navigator.userAgent.includes("MiaLiveVoice/1");', source)
        self.assertRegex(source, r"(?:const|let) guestMode = !nativeVoice && !liveVoice;")

    def test_guest_does_not_save_history(self):
        self.assertRegex(source, r"function saveHistory\(\)\s*\{\s*if \(guestMode\) return;")

    def test_guest_does_not_restore_history(self):
        self.assertRegex(source, r"if \(!guestMode\) \{\s*try \{\s*const saved = JSON.parse\(localStorage.getItem\(memoryKey\)")

    def test_guest_does_not_send_history_to_engine(self):
        self.assertIn("...(guestMode ? [] : history.slice(-4))", source)

    def test_guest_does_not_persist_offline_queue(self):
        self.assertRegex(source, r"function persistOfflineQueue\(next\)\s*\{\s*if \(guestMode\) return false;")

    def test_guest_does_not_replay_offline_queue(self):
        self.assertRegex(source, r"async function replayOfflineQuestions\(\)\s*\{\s*if \(guestMode\) return;")

    def test_guest_does_not_append_history_after_response(self):
        self.assertGreaterEqual(
            source.count('if (!guestMode) history = [...history.slice(-98)'),
            2,
            "Les reponses en ligne et les reprises hors ligne doivent etre isolees.",
        )

    def test_guest_offline_response_does_not_queue_question(self):
        self.assertRegex(
            source,
            r'function offlineAnswer\(question\)\s*\{\s*if \(guestMode\) return',
        )

    def test_saved_history_is_validated_as_array(self):
        self.assertIn("if (Array.isArray(saved)) {", source)
        self.assertIn("saved.filter(m => m &&", source)

    def test_guest_does_not_read_local_history(self):
        self.assertRegex(source, r"if \(!guestMode\) \{\s*try \{\s*const saved")
        self.assertNotIn('if (guestMode) throw new Error(', source)

    def test_guest_never_erases_existing_storage(self):
        self.assertNotIn('localStorage.removeItem(memoryKey)', source)
        self.assertNotIn('localStorage.clear()', source)

    def test_legacy_storage_keys_are_preserved(self):
        self.assertIn('const memoryKey = "mia.conversation.v1";', source)
        self.assertIn('const offlineQueueKey = "mia.android.pending-questions.v1";', source)


if __name__ == "__main__":
    unittest.main()
