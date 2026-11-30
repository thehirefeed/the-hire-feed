const container = document.getElementById('jobs-container');
const count = document.getElementById('job-count');
const empty = document.getElementById('empty-state');
const error = document.getElementById('error-state');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function dateLabel(date) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

function render(jobs) {
  container.innerHTML = '';
  count.textContent = `${jobs.length} ${jobs.length === 1 ? 'JOB' : 'JOBS'}`;

  if (!jobs.length) {
    empty.hidden = false;
    return;
  }

  empty.hidden = true;

  const groups = {};

  jobs.forEach(j => {
    const d = j.postedDate || 'Undated';
    (groups[d] ??= []).push(j);
  });

  Object.keys(groups)
    .sort((a, b) => b.localeCompare(a))
    .forEach((date, index) => {

      const list = groups[date];

      const group = document.createElement('section');

      group.className = 'date-group' + (index === 0 ? '' : ' closed');

      group.innerHTML = `
        <button class="date-toggle" aria-expanded="${index === 0}">
          <span>
            <span class="date-title">
              ${date === 'Undated' ? 'Earlier posts' : esc(dateLabel(date))}
            </span>
            <span class="date-sub">
              ${list.length} ${list.length === 1 ? 'opportunity' : 'opportunities'} posted
            </span>
          </span>
          <span class="date-right">
            VIEW JOBS <span class="chevron">⌄</span>
          </span>
        </button>

        <div class="date-jobs">

          ${list.map(job => `

            <article class="job-card">

              ${job.imageUrl ? `
                <div class="job-image">
                  <img
                    src="${esc(job.imageUrl)}"
                    alt="${esc(job.company)} job image"
                    loading="lazy"
                    style="width:100%;max-width:180px;height:120px;object-fit:contain;border-radius:10px;"
                  >
                </div>
              ` : ''}

              <div>
                <div class="job-topline">
                  <span class="tag">${esc(job.category || 'JOB')}</span>

                  ${job.jobType ? `
                    <span class="tag type">${esc(job.jobType)}</span>
                  ` : ''}

                  <span class="company">${esc(job.company)}</span>
                </div>

                <h3>${esc(job.role)}</h3>

                <div class="job-meta">

                  ${job.qualification ? `<span>${esc(job.qualification)}</span>` : ''}

                  ${job.batches ? `<span>Batch: ${esc(job.batches)}</span>` : ''}

                  ${job.salary ? `<span>${esc(job.salary)}</span>` : ''}

                  ${job.location ? `<span>${esc(job.location)}</span>` : ''}

                  ${job.lastDate ? `<span>Last date: ${esc(job.lastDate)}</span>` : ''}

                </div>
              </div>

              <a
                class="apply-button"
                href="${esc(job.applyLink)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                APPLY NOW ↗
              </a>

            </article>

          `).join('')}

        </div>
      `;

      group.querySelector('.date-toggle').addEventListener('click', () => {
        group.classList.toggle('closed');

        group.querySelector('button').setAttribute(
          'aria-expanded',
          String(!group.classList.contains('closed'))
        );
      });

      container.appendChild(group);
    });
}

fetch('/api/jobs')
  .then(r => {
    if (!r.ok) throw Error('Could not load');
    return r.json();
  })
  .then(data => render(Array.isArray(data.jobs) ? data.jobs : []))
  .catch(() => {
    container.innerHTML = '';
    count.textContent = '';
    error.hidden = false;
  });
