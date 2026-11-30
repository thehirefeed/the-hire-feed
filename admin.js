const $ = id => document.getElementById(id);

let key = sessionStorage.getItem('thf_admin_key') || '';
let jobs = [];
let selectedImage = '';

async function api(method = 'GET', body) {
  const url = method === 'GET' ? '/api/jobs?admin=1' : '/api/jobs';

  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { 'Authorization': 'Bearer ' + key } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const data = await res.json().catch(() => ({
    error: 'Unexpected server response'
  }));

  if (!res.ok) throw Error(data.error || 'Request failed');

  return data;
}

function message(text, ok = true) {
  $('form-message').textContent = text;
  $('form-message').className = ok ? 'success' : 'error';
}

function showDashboard() {
  $('login-panel').hidden = true;
  $('dashboard').hidden = false;
  loadJobs();
}

async function loadJobs() {
  try {
    const data = await api();

    jobs = data.jobs || [];

    $('total').textContent = `${jobs.length} jobs`;

    $('job-list').innerHTML = jobs.length
      ? jobs.sort((a, b) =>
          (b.postedDate || '').localeCompare(a.postedDate || '')
        ).map(j => `
          <div class="admin-job">
            <div>
              <strong>${escapeHtml(j.role)}</strong>
              <small>${escapeHtml(j.company)} · ${escapeHtml(j.postedDate || '')}</small>
            </div>
            <div class="job-actions">
              <button class="secondary" data-edit="${j.id}">Edit</button>
              <button class="delete" data-delete="${j.id}">Delete</button>
            </div>
          </div>
        `).join('')
      : '<div class="empty">No jobs published yet.</div>';

  } catch (e) {
    if (e.message.toLowerCase().includes('unauthorized')) {
      sessionStorage.removeItem('thf_admin_key');
      key = '';
      $('dashboard').hidden = true;
      $('login-panel').hidden = false;
      $('login-error').textContent =
        'Your admin key was not accepted. Please log in again.';
    } else {
      $('job-list').textContent = e.message;
    }
  }
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// Image selection and preview
$('job-image').addEventListener('change', e => {
  const file = e.target.files[0];

  selectedImage = '';

  if (!file) return;

  const allowed = ['image/jpeg', 'image/png', 'image/webp'];

  if (!allowed.includes(file.type)) {
    alert('Please select a JPG, PNG or WebP image.');
    e.target.value = '';
    return;
  }

  if (file.size > 1500000) {
    alert('Image must be smaller than 1.5 MB.');
    e.target.value = '';
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    selectedImage = reader.result;

    $('image-preview').src = selectedImage;
    $('image-preview-container').hidden = false;
  };

  reader.onerror = () => {
    alert('Could not read this image. Please try another one.');
  };

  reader.readAsDataURL(file);
});

// Login
$('login-form').addEventListener('submit', async e => {
  e.preventDefault();

  key = $('admin-key').value;

  try {
    await api();

    sessionStorage.setItem('thf_admin_key', key);
    $('login-error').textContent = '';

    showDashboard();

  } catch (err) {
    $('login-error').textContent =
      'Incorrect key or server is not configured yet.';
  }
});

// Logout
$('logout').onclick = () => {
  sessionStorage.removeItem('thf_admin_key');

  key = '';

  $('dashboard').hidden = true;
  $('login-panel').hidden = false;
  $('admin-key').value = '';
};

// Reset form
function resetForm() {
  $('job-form').reset();

  $('job-id').value = '';
  $('form-title').textContent = 'Add a job';
  $('save-button').textContent = 'Publish job';
  $('cancel-edit').hidden = true;

  $('form-message').textContent = '';

  selectedImage = '';

  $('image-preview').removeAttribute('src');
  $('image-preview-container').hidden = true;
}

$('cancel-edit').onclick = resetForm;

// Publish or update job
$('job-form').addEventListener('submit', async e => {
  e.preventDefault();

  const id = $('job-id').value;

  const payload = {
    company: $('company').value.trim(),
    role: $('role').value.trim(),
    category: $('category').value,
    jobType: $('jobType').value,
    qualification: $('qualification').value.trim(),
    batches: $('batches').value.trim(),
    salary: $('salary').value.trim(),
    location: $('location').value.trim(),
    lastDate: $('lastDate').value.trim(),
    applyLink: $('applyLink').value.trim()
  };

  if (selectedImage) {
    payload.imageData = selectedImage;
  }

  $('save-button').disabled = true;

  try {
    await api(
      id ? 'PUT' : 'POST',
      id ? { id, ...payload } : payload
    );

    message(
      id ? 'Job updated successfully.' : 'Job published successfully.'
    );

    resetForm();

    await loadJobs();

  } catch (err) {
    message(err.message, false);

  } finally {
    $('save-button').disabled = false;
  }
});

// Edit and delete jobs
$('job-list').addEventListener('click', async e => {
  const edit = e.target.dataset.edit;
  const del = e.target.dataset.delete;

  if (edit) {
    const j = jobs.find(x => x.id === edit);

    if (!j) return;

    Object.keys(j).forEach(k => {
      const el = $(k);

      if (el) el.value = j[k] || '';
    });

    $('job-id').value = j.id;

    $('form-title').textContent = 'Edit job';
    $('save-button').textContent = 'Save changes';
    $('cancel-edit').hidden = false;

    selectedImage = '';

    if (j.imageUrl) {
      $('image-preview').src = j.imageUrl;
      $('image-preview-container').hidden = false;
    } else {
      $('image-preview').removeAttribute('src');
      $('image-preview-container').hidden = true;
    }

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  }

  if (del) {
    const j = jobs.find(x => x.id === del);

    if (!j || !confirm(`Delete ${j.role} at ${j.company}?`)) {
      return;
    }

    try {
      await api('DELETE', { id: del });

      message('Job deleted.');

      await loadJobs();

    } catch (err) {
      message(err.message, false);
    }
  }
});

// Restore admin session
if (key) {
  showDashboard();
}
