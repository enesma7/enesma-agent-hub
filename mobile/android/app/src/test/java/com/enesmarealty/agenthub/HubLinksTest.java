package com.enesmarealty.agenthub;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class HubLinksTest {
    @Test
    public void hubStaysInApp() {
        assertEquals("inapp", HubLinks.classify("https://agent.enesmarealty.com/#/"));
        assertEquals("inapp", HubLinks.classify("https://app.enesmarealty.com/transactions/"));
        assertEquals("inapp", HubLinks.classify("https://app.enesmarealty.com/esign/"));
        assertEquals("inapp", HubLinks.classify("https://script.google.com/macros/s/abc/exec"));
        assertEquals("inapp", HubLinks.classify("https://localhost/"));
    }

    @Test
    public void googleSignInLeavesWebView() {
        assertEquals("oauth", HubLinks.classify("https://accounts.google.com/o/oauth2/v2/auth?client_id=x"));
        assertEquals("oauth", HubLinks.classify("https://accounts.youtube.com/accounts/SetSID"));
    }

    @Test
    public void externalLinks() {
        assertEquals("external", HubLinks.classify("https://drive.google.com/file/d/abc/view"));
        assertEquals("external", HubLinks.classify("https://docs.google.com/document/d/abc/edit"));
        assertEquals("external", HubLinks.classify("https://www.youtube.com/watch?v=abc"));
        assertEquals("external", HubLinks.classify("https://shop.enesmarealty.com/"));
        assertEquals("system", HubLinks.classify("mailto:agent@example.com"));
        assertEquals("scheme", HubLinks.classify("enesmahub://oauth?code=1&state=2"));
        assertEquals("ignore", HubLinks.classify("about:blank"));
    }

    @Test
    public void cleartextUpgrade() {
        assertEquals("https://agent.enesmarealty.com/#/", HubLinks.preferHttps("http://agent.enesmarealty.com/#/"));
    }
}
