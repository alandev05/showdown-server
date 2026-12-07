import { config } from "../config.js";

const GITHUB_API = "https://api.github.com";

interface RepoSummary {
  id: number;
  full_name: string;
}


// github error as 502
class GitHubError extends Error {
  status = 502;
}


// github headers
function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "showdown-server",
  };

  if (config.githubToken) {
    headers.Authorization = `Bearer ${config.githubToken}`;
  }

  return headers;
}


// github fetch
async function githubFetch(url: string): Promise<Response> {
  try {
    return await fetch(url, { headers: githubHeaders() });
  } catch {
    throw new GitHubError("github unreachable");
  }
}


// repo or null
async function getRepo(repoId: number): Promise<RepoSummary | null> {
  const response = await githubFetch(`${GITHUB_API}/repositories/${repoId}`);

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new GitHubError(`github repo lookup failed: ${response.status}`);
  }

  const repo = (await response.json()) as RepoSummary;
  return repo;
}


// bot source or null
async function fetchBotSource(repoId: number): Promise<string | null> {
  const response = await githubFetch(
    `${GITHUB_API}/repositories/${repoId}/contents/bot.js`,
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new GitHubError(`github bot.js fetch failed: ${response.status}`);
  }

  const file = (await response.json()) as {
    content?: string;
    encoding?: string;
  };

  if (!file.content) {
    return null;
  }

  // decode base64
  const source = Buffer.from(file.content, "base64").toString("utf8");
  return source;
}

export { getRepo, fetchBotSource };
