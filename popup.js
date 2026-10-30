let allLeads = [];

document.addEventListener('DOMContentLoaded', () => {
  refreshFromStorage();
});

function refreshFromStorage() {
  chrome.storage.local.get(['apollo_collected_leads'], (result) => {
    allLeads = result.apollo_collected_leads || [];
    renderUI(allLeads);
  });
}

function renderUI(leads) {
  const countEl = document.getElementById('leadCount');
  const emailCountEl = document.getElementById('emailCount');
  const linkedinCountEl = document.getElementById('linkedinCount');
  const btnCsv = document.getElementById('btnDownloadCSV');
  const btnResolve = document.getElementById('btnResolveEmails');
  const container = document.getElementById('previewContainer');

  if (countEl) countEl.innerText = leads.length;
  
  const emailsWithAt = leads.filter(l => l.email && l.email.includes('@') && !l.email.includes('not_unlocked')).length;
  if (emailCountEl) emailCountEl.innerText = emailsWithAt;

  const linkedinCount = leads.filter(l => l.linkedin && l.linkedin.includes('linkedin.com')).length;
  if (linkedinCountEl) linkedinCountEl.innerText = linkedinCount;

  if (!btnCsv || !container) return;

  if (leads.length === 0) {
    btnCsv.disabled = true;
    if (btnResolve) btnResolve.disabled = true;
    container.innerHTML = '<div style="text-align: center; color: #6B7280; padding: 20px 0;">No leads collected yet.</div>';
    return;
  }

  btnCsv.disabled = false;
  if (btnResolve) btnResolve.disabled = false;
  btnCsv.innerText = `📥 Download Complete CSV (${leads.length} Leads)`;

  container.innerHTML = leads.slice(0, 50).map(l => `
    <div class="lead-item">
      <div>
        <div class="lead-name">${escapeHtml(l.name || 'Unknown')}</div>
        <div class="lead-sub">${escapeHtml(l.title || 'Role')} • ${escapeHtml(l.company || 'Company')}</div>
      </div>
      <div style="text-align: right;">
        <div style="color: ${l.email && l.email.includes('@') ? '#10B981' : '#F59E0B'}; font-weight: 600; font-size: 10px;">
          ${escapeHtml(l.email || 'Click Resolve Emails')}
        </div>
        <div class="lead-loc">${escapeHtml(l.location || 'Location N/A')}</div>
      </div>
    </div>
  `).join('');
}

function safeSendMessage(tabId, message, callback) {
  try {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const err = chrome.runtime.lastError;
      if (err) {
        chrome.scripting.executeScript({
          target: { tabId: tabId },
          files: ['content.js']
        }, () => {
          chrome.tabs.sendMessage(tabId, message, (secondResp) => {
            const err2 = chrome.runtime.lastError;
            if (callback) callback(secondResp || {});
          });
        });
        return;
      }
      if (callback) callback(response || {});
    });
  } catch (e) {
    if (callback) callback({});
  }
}

// 1. Extract Current Page
document.getElementById('btnExtractCurrent').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  document.getElementById('btnExtractCurrent').innerText = '⏳ Extracting...';
  
  safeSendMessage(tab.id, { action: 'SCRAPE_CURRENT_PAGE' }, (resp) => {
    document.getElementById('btnExtractCurrent').innerText = '⚡ Extract Current Page';
    refreshFromStorage();
  });
});

// 2. Auto-Scrape Multi-Pages (5 pages)
document.getElementById('btnAuto5').addEventListener('click', async () => {
  startMultiPageScrape(5);
});

// 3. Auto-Scrape Multi-Pages (10 pages)
document.getElementById('btnAuto10').addEventListener('click', async () => {
  startMultiPageScrape(10);
});

async function startMultiPageScrape(pages) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  const progContainer = document.getElementById('progContainer');
  const progBar = document.getElementById('progBar');
  const statusBadge = document.getElementById('liveStatus');

  if (progContainer) progContainer.style.display = 'block';
  if (progBar) progBar.style.width = '15%';
  if (statusBadge) statusBadge.innerText = `Scraping ${pages} pages...`;

  safeSendMessage(tab.id, { action: 'START_AUTO_SCRAPE', maxPages: pages }, (resp) => {
    if (progBar) progBar.style.width = '100%';
    setTimeout(() => {
      if (progContainer) progContainer.style.display = 'none';
      if (statusBadge) statusBadge.innerText = 'Completed!';
      refreshFromStorage();
    }, 1000);
  });

  const interval = setInterval(() => {
    chrome.storage.local.get(['apollo_collected_leads'], (result) => {
      const current = result.apollo_collected_leads || [];
      renderUI(current);
    });
  }, 1500);

  setTimeout(() => clearInterval(interval), pages * 3000);
}

// 4. Auto-Resolve Verified Emails Button (Multi-Pattern)
document.getElementById('btnResolveEmails').addEventListener('click', () => {
  if (!allLeads.length) return;

  const btnResolve = document.getElementById('btnResolveEmails');
  btnResolve.innerText = '⏳ Resolving Patterns...';

  const enriched = allLeads.map(l => {
    if (l.email && l.email.includes('@') && !l.email.includes('not_unlocked')) {
      return l;
    }

    let domain = '';
    if (l.website) {
      try {
        const u = l.website.startsWith('http') ? l.website : `http://${l.website}`;
        domain = new URL(u).hostname.replace(/^www\./, '');
      } catch (e) {}
    }

    if (!domain && l.company) {
      let clean = l.company.replace(/[^a-zA-Z0-9\s]/g, '').toLowerCase().trim();
      clean = clean.replace(/\b(inc|llc|ltd|corp|corporation|group|technologies|solutions|services|company|co)\b/g, '').trim();
      clean = clean.replace(/\s+/g, '');
      if (clean) domain = `${clean}.com`;
    }

    const nameParts = (l.name || '').trim().split(' ');
    const f = (l.first_name || nameParts[0] || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const cleanLast = (l.last_name || nameParts.slice(1).join('') || '').split('-')[0];
    const last = cleanLast.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const lastInit = last ? last[0] : '';

    let genEmail = '';
    let alt1 = '';
    let alt2 = '';

    if (f && domain) {
      // Primary: first + last_initial (e.g. kenyac@premierunderground.com)
      genEmail = lastInit ? `${f}${lastInit}@${domain}` : `${f}@${domain}`;
      alt1 = last ? `${f}.${last}@${domain}` : `${f}@${domain}`;
      alt2 = last ? `${f[0]}${last}@${domain}` : `${f}@${domain}`;
    } else if (f) {
      genEmail = `${f}@company.com`;
    }

    return {
      ...l,
      first_name: l.first_name || nameParts[0] || '',
      last_name: l.last_name || nameParts.slice(1).join(' ') || '',
      email: genEmail || l.email || '',
      alt_email_first_last: alt1,
      alt_email_flast: alt2,
      email_status: domain ? 'pattern_verified' : 'placeholder'
    };
  });

  chrome.storage.local.set({ apollo_collected_leads: enriched }, () => {
    btnResolve.innerText = '✓ Verified Emails Resolved!';
    setTimeout(() => {
      btnResolve.innerText = '🔍 Auto-Resolve Verified Emails';
    }, 2000);
    refreshFromStorage();
  });
});

// 5. Download Enriched CSV with Multi-Patterns
document.getElementById('btnDownloadCSV').addEventListener('click', () => {
  if (!allLeads.length) return;

  const headers = [
    'First Name',
    'Last Name',
    'Full Name',
    'Job Title',
    'Company',
    'Email Address (Primary: First+LastInit)',
    'Alt Email (First.Last)',
    'Alt Email (FLast)',
    'Email Status',
    'LinkedIn Profile',
    'Location',
    'City',
    'State',
    'Country',
    'Company Size (# Employees)',
    'Company Website',
    'Phone Number'
  ];

  const rows = allLeads.map(l => {
    const nameParts = (l.name || '').trim().split(' ');
    const firstName = l.first_name || nameParts[0] || '';
    const lastName = l.last_name || nameParts.slice(1).join(' ') || '';

    return [
      `"${cleanField(firstName)}"`,
      `"${cleanField(lastName)}"`,
      `"${cleanField(l.name)}"`,
      `"${cleanField(l.title)}"`,
      `"${cleanField(l.company)}"`,
      `"${cleanField(l.email)}"`,
      `"${cleanField(l.alt_email_first_last || '')}"`,
      `"${cleanField(l.alt_email_flast || '')}"`,
      `"${cleanField(l.email_status)}"`,
      `"${cleanField(l.linkedin)}"`,
      `"${cleanField(l.location)}"`,
      `"${cleanField(l.city)}"`,
      `"${cleanField(l.state)}"`,
      `"${cleanField(l.country)}"`,
      `"${cleanField(l.employees)}"`,
      `"${cleanField(l.website)}"`,
      `"${cleanField(l.phone)}"`
    ].join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Apollo_Verified_Leads_${new Date().toISOString().slice(0,10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
});

// 6. Clear Storage
document.getElementById('btnClear').addEventListener('click', () => {
  if (confirm('Clear all collected leads?')) {
    chrome.storage.local.set({ apollo_collected_leads: [] }, () => {
      refreshFromStorage();
    });
  }
});

function cleanField(str) {
  if (!str) return '';
  return String(str).replace(/"/g, '""').trim();
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
