const GH_API = 'https://api.github.com';

function send(res, status, body) {
  res.status(status)
    .setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  return res.send(body);
}

function config() {
  const {
    GITHUB_TOKEN,
    GITHUB_OWNER,
    GITHUB_REPO,
    GITHUB_BRANCH = 'main',
    JOBS_FILE_PATH = 'data/jobs.json',
    ADMIN_KEY
  } = process.env;

  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO || !ADMIN_KEY) {
    throw Error('Server configuration is incomplete.');
  }

  return {
    GITHUB_TOKEN,
    GITHUB_OWNER,
    GITHUB_REPO,
    GITHUB_BRANCH,
    JOBS_FILE_PATH,
    ADMIN_KEY
  };
}

async function github(path, method = 'GET', body) {
  const c = config();

  const url = `${GH_API}/repos/${c.GITHUB_OWNER}/${c.GITHUB_REPO}/contents/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;

  const r = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${c.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  const data = await r.json().catch(() => ({}));

  if (!r.ok) {
    const err = new Error(data.message || 'GitHub request failed');
    err.status = r.status;
    throw err;
  }

  return data;
}

async function getJobs() {
  const c = config();

  try {
    const file = await github(c.JOBS_FILE_PATH);

    const decoded = Buffer.from(
      file.content.replace(/\n/g, ''),
      'base64'
    ).toString('utf8');

    return {
      jobs: JSON.parse(decoded),
      sha: file.sha
    };
  } catch (e) {
    if (e.status === 404) {
      return { jobs: [], sha: null };
    }
    throw e;
  }
}

async function saveJobs(jobs, sha, message) {
  const c = config();

  const content = Buffer.from(
    JSON.stringify(jobs, null, 2) + '\n'
  ).toString('base64');

  const payload = {
    message,
    content,
    branch: c.GITHUB_BRANCH
  };

  if (sha) payload.sha = sha;

  await github(c.JOBS_FILE_PATH, 'PUT', payload);
}

// UPDATED IMAGE UPLOAD FUNCTION
async function uploadImage(dataUrl, jobId) {
  const c = config();

  if (!dataUrl) return null;

  const match = dataUrl.match(
    /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/
  );

  if (!match) {
    throw Error('Please upload a JPG, PNG or WebP image.');
  }

  const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length > 1500000) {
    throw Error('Image is too large. Use an image under 1.5 MB.');
  }

  const path = `uploads/jobs/${jobId}.${extension}`;

  let existingSha;

  try {
    const existing = await github(path);
    existingSha = existing.sha;
  } catch (e) {
    if (e.status !== 404) {
      throw e;
    }
  }

  const payload = {
    message: `Upload job image: ${jobId}`,
    content: buffer.toString('base64'),
    branch: c.GITHUB_BRANCH
  };

  if (existingSha) {
    payload.sha = existingSha;
  }

  await github(path, 'PUT', payload);

  return `https://raw.githubusercontent.com/${c.GITHUB_OWNER}/${c.GITHUB_REPO}/${c.GITHUB_BRANCH}/${path}?v=${Date.now()}`;
}

function validAuth(req, c) {
  return req.headers.authorization === `Bearer ${c.ADMIN_KEY}`;
}

module.exports = async function handler(req, res) {
  try {
    const c = config();
    const method = req.method;

    // Public website can read published jobs.
    // Admin requests must provide the correct key.
    if (method === 'GET') {
      if (req.query && req.query.admin === '1' && !validAuth(req, c)) {
        return send(res, 401, { error: 'Unauthorized.' });
      }

      const data = await getJobs();
      return send(res, 200, { jobs: data.jobs });
    }

    if (!validAuth(req, c)) {
      return send(res, 401, {
        error: 'Unauthorized. Check your admin key.'
      });
    }

    const data = await getJobs();
    const jobs = data.jobs;

    const body = req.body && typeof req.body === 'object'
      ? req.body
      : {};

    if (method === 'POST' || method === 'PUT') {
      if (!body.company || !body.role || !body.applyLink) {
        return send(res, 400, {
          error: 'Company, role and application link are required.'
        });
      }

      if (!/^https?:\/\//i.test(body.applyLink)) {
        return send(res, 400, {
          error: 'Application link must start with https:// or http://'
        });
      }

      const payload = { ...body };

      delete payload.imageData;
      delete payload.imageName;

      if (method === 'POST') {
        const id = Date.now().toString(36) +
          Math.random().toString(36).slice(2, 7);

        const imageUrl = body.imageData
          ? await uploadImage(body.imageData, id)
          : '';

        const job = {
          ...payload,
          id,
          imageUrl,
          postedDate: new Date().toISOString().slice(0, 10)
        };

        jobs.push(job);

        await saveJobs(
          jobs,
          data.sha,
          `Add job: ${job.role}`
        );

        return send(res, 201, { job });
      }

      const i = jobs.findIndex(j => j.id === body.id);

      if (i < 0) {
        return send(res, 404, { error: 'Job not found.' });
      }

      const original = jobs[i];

      const imageUrl = body.imageData
        ? await uploadImage(body.imageData, original.id)
        : original.imageUrl || '';

      jobs[i] = {
        ...original,
        ...payload,
        id: original.id,
        imageUrl,
        postedDate: original.postedDate
      };

      await saveJobs(
        jobs,
        data.sha,
        `Update job: ${jobs[i].role}`
      );

      return send(res, 200, { job: jobs[i] });
    }

    if (method === 'DELETE') {
      const updated = jobs.filter(j => j.id !== body.id);

      if (updated.length === jobs.length) {
        return send(res, 404, { error: 'Job not found.' });
      }

      await saveJobs(
        updated,
        data.sha,
        'Delete job post'
      );

      return send(res, 200, { success: true });
    }

    return send(res, 405, {
      error: 'Method not allowed.'
    });

  } catch (e) {
    return send(
      res,
      e.status === 409 ? 409 : 500,
      {
        error: e.status === 409
          ? 'Another update happened at the same time. Refresh and try again.'
          : e.message || 'Server error.'
      }
    );
  }
};
