// 明确传入已审阅的学习仓提交。只发这一笔，重跑同一提交只查发布结果。
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { openBrowser, pages } from './environment.mjs'

const repo = 'Xinran1205/tech-knowledge'
const target = 'https://github.com/' + repo + '.git'
const reader = ['book.css','book.js','build.mjs','environment.mjs','finder.js','package.json','package-lock.json',
  'publish.mjs','publish.test.mjs','template.html','verify.mjs','widgets.js']
const allowed = new Set([...pages,...reader.map(file => 'reader/' + file)].map(file => 'lessons/agentflow/' + file))
const branch = 'refs/heads/main'
const cwd = resolve(import.meta.dirname, '../../..')
const run = (program, ...args) => execFileSync(program, args, { cwd, encoding:'utf8', windowsHide:true, timeout:60000 }).trimEnd()
const git = (...args) => run('git', ...args)

export function plan({ revision, head, ref, origin, remote, parents, paths, dirty }) {
  if (!/^[0-9a-f]{40}$/.test(revision) || head !== revision || ref !== branch)
    throw Error('请核对学习仓 main 的完整提交号')
  if (origin !== target) throw Error('学习仓推送目标不符')
  if (remote === revision) return 'verify'
  if (dirty) throw Error('教材目录仍有未提交的内容')
  if (!paths.length || paths.some(path => !allowed.has(path)))
    throw Error('提交必须仅含本次教材源文件')
  if (parents !== remote || !/^[0-9a-f]{40}$/.test(remote)) throw Error('远端 main 必须是本次提交的唯一父版本')
  return 'push'
}

function inspect(revision) {
  const head = git('rev-parse', 'HEAD')
  return plan({
    revision, head, ref:git('symbolic-ref', 'HEAD'),
    origin:git('remote', 'get-url', '--push', '--all', 'origin'),
    remote:git('ls-remote', '--exit-code', target, branch).split('\t')[0],
    parents:git('show', '-s', '--format=%P', head),
    paths:git('diff-tree', '--no-commit-id', '--no-renames', '-r', '--name-only', '-z', head).split('\0').filter(Boolean),
    dirty:git('status', '--porcelain', '-uall', '--', 'lessons/agentflow')
  })
}

async function deployment(revision) {
  for (let i = 0; i < 90; i++) {
    const [job] = JSON.parse(run('gh', 'run', 'list', '--repo', repo, '--workflow', 'agentflow-pages.yml',
      '--commit', revision, '--branch', 'main', '--limit', '1', '--json', 'status,conclusion,url'))
    if (job?.status === 'completed') {
      if (job.conclusion !== 'success') throw Error('部署未通过 ' + job.url)
      console.log('部署通过', job.url)
      return
    }
    await sleep(10000)
  }
  throw Error('等待部署超时，请按原提交号续查')
}

async function checkOnline(revision) {
  const browser = await openBrowser()
  try {
    const tab = await browser.newPage()
    await tab.setExtraHTTPHeaders({ 'Cache-Control':'no-cache' })
    const url = 'https://xinran1205.github.io/tech-knowledge/agentflow/#SYSTEM.md/series'
    const title = git('show', revision + ':lessons/agentflow/SYSTEM.md').split('\n')[0].slice(2).trim()
    const current = () => tab.evaluate(() => document.querySelector('meta[name=book-revision]')?.content)
    for (let i = 0; i < 20; i++) {
      if (i === 0) await tab.goto(url)
      else await tab.reload()
      if (await current() === revision) {
        for (const refresh of [false,true]) {
          if (refresh) await tab.reload()
          if (await current() !== revision || tab.url() !== url || await tab.locator('article h1').innerText() !== title ||
              await tab.locator('.step a:last-child').getAttribute('href') !== '#DATA.md/series')
            throw Error('在线版本或架构连读入口不符')
        }
        console.log('在线直达与刷新通过', revision, url)
        return
      }
      await sleep(6000)
    }
    throw Error('线上仍未读到本次提交，请按原提交号续查')
  } finally {
    await browser.close()
  }
}

async function publish(revision) {
  if (inspect(revision) === 'push') {
    git('diff', '--check', revision + '^', revision)
    const options = { cwd, stdio:'inherit', windowsHide:true }
    execFileSync(process.execPath, ['--test','lessons/agentflow/reader/publish.test.mjs'], options)
    execFileSync('python', ['-B','scripts/study.py','check'], options)
    execFileSync(process.execPath, ['lessons/agentflow/reader/build.mjs'], { ...options, env:{...process.env,GITHUB_SHA:revision} })
    if (inspect(revision) === 'push')
      git('push', '--no-follow-tags', '--recurse-submodules=no', 'origin', revision + ':' + branch)
  }
  console.log('远端教材提交', revision)
  await deployment(revision)
  await checkOnline(revision)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  await publish(process.argv[2])
}
