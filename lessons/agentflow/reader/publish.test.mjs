import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plan } from './publish.mjs'

const revision = 'a'.repeat(40), remote = 'b'.repeat(40)
const paths = ['lessons/agentflow/15-order.md', 'lessons/agentflow/reader/widgets.js']
const clean = { revision, head:revision, ref:'refs/heads/main', origin:'https://github.com/Xinran1205/tech-knowledge.git',
  remote, parents:remote, paths, dirty:'' }

test('仅发送已核对的单个教材提交', () => {
  assert.equal(plan(clean), 'push')
  const agent = ['lessons/agent-engineering/06-planning.md','lessons/agent-engineering/reader/course.js']
  assert.equal(plan({...clean, paths:agent}), 'push')
  assert.equal(plan({...clean, paths:[...agent,...paths]}), 'push')
  assert.throws(() => plan({...clean, dirty:' M lessons/agent-engineering/06-planning.md'}))
  for (const change of [{head:remote}, {revision:revision.slice(0,7)}, {ref:'refs/heads/topic'},
    {origin:clean.origin + '\nhttps://example.org'}, {parents:remote + ' ' + revision},
    {remote:'c'.repeat(40)}, {dirty:' M lessons/agentflow/README.md'}, {paths:[]}])
    assert.throws(() => plan({...clean,...change}))
})

test('拒绝混入未入书的草稿、生成物、工作流和课堂文件', () => {
  for (const file of ['lessons/agentflow/draft.md','lessons/agentflow/index.html','lessons/agentflow/reader/notes.json',
    'lessons/agent-engineering/AGENTS.md','lessons/agent-engineering/index.html','lessons/agent-engineering/draft.md',
    'lessons/agent-engineering/reader/secrets.txt','lessons/onceseen/README.md',
    'lessons/agentflow/reader/test.html','.github/workflows/agentflow-pages.yml','LEARNING-STATE.md'])
    assert.throws(() => plan({...clean, paths:[...paths,file]}), /仅含/)
})

test('已在远端时跳过推送，续查不受新草稿干扰', () => {
  assert.equal(plan({...clean, remote:revision, dirty:'?? lessons/agentflow/draft.md'}), 'verify')
})
