// 明确传入已审阅的学习仓提交。只发这一笔，重跑同一提交只查发布结果。
import { execFileSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { openBrowser, pages } from './environment.mjs'
import { catalog } from '../../agent-engineering/reader/catalog.mjs'

const repo = 'Xinran1205/tech-knowledge'
const target = 'https://github.com/' + repo + '.git'
const reader = ['book.css','book.js','build.mjs','environment.mjs','finder.js','package.json','package-lock.json',
  'publish.mjs','publish.test.mjs','template.html','verify.mjs','widgets.js']
const books = [
  {dir:'lessons/agentflow', pages, reader, route:'SYSTEM.md/series', selector:'.step a:last-child[href="#DATA.md/series"]'},
  {dir:'lessons/agent-engineering', pages:catalog.map(([file]) => file),
    reader:['build.mjs','catalog.mjs','course.css','course.js','labs.js','verify.mjs'],
    route:'06-planning.md/observed', selector:'article #observed:focus'}
]
const allowed = new Set(books.flatMap(({dir,pages,reader}) => [
  ...pages.map(file => dir + '/' + file), ...reader.map(file => dir + '/reader/' + file)
]))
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
    dirty:git('status', '--porcelain', '-uall', '--', ...books.map(book => book.dir))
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

async function checkOnline(revision, {dir,route,selector}) {
  const browser = await openBrowser()
  try {
    const tab = await browser.newPage()
    await tab.setExtraHTTPHeaders({ 'Cache-Control':'no-cache' })
    const url = 'https://xinran1205.github.io/tech-knowledge/' + dir.split('/')[1] + '/#' + route
    const title = git('show', revision + ':' + dir + '/' + route.split('/')[0]).split('\n')[0].slice(2).trim()
    const current = () => tab.evaluate(() => document.querySelector('meta[name=book-revision]')?.content)
    for (let i = 0; i < 20; i++) {
      if (i === 0) await tab.goto(url)
      else await tab.reload()
      if (await current() === revision) {
        for (const refresh of [false,true]) {
          if (refresh) await tab.reload()
          if (await current() !== revision || tab.url() !== url || await tab.locator('article h1').innerText() !== title ||
              !await tab.locator(selector).isVisible())
            throw Error('在线版本或章节入口不符 ' + url)
        }
        console.log('在线直达与刷新通过', revision, url)
        return
      }
      await sleep(6000)
    }
    throw Error('线上仍未读到本次提交，请按原提交号续查 ' + url)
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
    for (const {dir} of books)
      execFileSync(process.execPath, [dir + '/reader/build.mjs'], { ...options, env:{...process.env,GITHUB_SHA:revision} })
    if (inspect(revision) === 'push')
      git('push', '--no-follow-tags', '--recurse-submodules=no', 'origin', revision + ':' + branch)
  }
  console.log('远端教材提交', revision)
  await deployment(revision)
  for (const book of books) await checkOnline(revision,book)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  await publish(process.argv[2])
}
