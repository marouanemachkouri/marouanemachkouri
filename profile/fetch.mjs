// profile/fetch.mjs — reads public data for the profile from the GitHub GraphQL + REST APIs.
// Writes profile/data/github.json. Without GITHUB_TOKEN it prints a note and exits 0.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(HERE, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set — skipping the fetch. The cards fall back to sample data.');
  process.exit(0);
}
const login = cfg.username;

const QUERY = `query($login:String!){
  user(login:$login){
    name login createdAt
    followers{ totalCount }
    repositories(privacy:PUBLIC, ownerAffiliations:OWNER, first:100){
      totalCount
      nodes{ name description url stargazerCount primaryLanguage{name} repositoryTopics(first:10){nodes{topic{name}}} }
    }
    contributionsCollection{
      totalCommitContributions totalIssueContributions totalPullRequestContributions
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
  body: JSON.stringify({ query: QUERY, variables: { login } }),
});
if (!res.ok) {
  console.error(`GitHub GraphQL returned ${res.status}. Leaving the previous data file untouched.`);
  process.exit(0);
}
const { data, errors } = await res.json();
if (errors) {
  console.error('GraphQL errors:', JSON.stringify(errors).slice(0, 400));
  process.exit(0);
}
const u = data.user;
const repos = u.repositories.nodes || [];
const languages = {};
for (const r of repos) {
  const lr = await fetch(`https://api.github.com/repos/${login}/${r.name}/languages`, {
    headers: { Authorization: `bearer ${token}`, 'User-Agent': 'profile-cards' },
  });
  if (!lr.ok) continue;
  const langs = await lr.json();
  for (const [k, v] of Object.entries(langs)) languages[k] = (languages[k] || 0) + v;
}
const calendar = u.contributionsCollection.contributionCalendar.weeks.flatMap(w =>
  w.contributionDays.map(x => ({ d: x.date, c: x.contributionCount }))
);
const out = {
  fetchedAt: new Date().toISOString(),
  login,
  name: u.name || login,
  since: String(u.createdAt).slice(0, 4),
  followers: u.followers.totalCount,
  repos: u.repositories.totalCount,
  stars: repos.reduce((a, r) => a + (r.stargazerCount || 0), 0),
  commits: u.contributionsCollection.totalCommitContributions,
  prs: u.contributionsCollection.totalPullRequestContributions,
  issues: u.contributionsCollection.totalIssueContributions,
  contributions: u.contributionsCollection.contributionCalendar.totalContributions,
  calendar,
  languages: Object.entries(languages).map(([name, bytes]) => ({ name, bytes })),
  repoStats: repos.map(r => ({
    name: r.name, url: r.url, description: r.description || '', stars: r.stargazerCount,
    language: r.primaryLanguage ? r.primaryLanguage.name : '',
    topics: (r.repositoryTopics.nodes || []).map(t => t.topic.name),
  })),
};
mkdirSync(join(HERE, 'data'), { recursive: true });
writeFileSync(join(HERE, 'data', 'github.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote profile/data/github.json — ${out.contributions} contributions, ${out.repos} public repos.`);
