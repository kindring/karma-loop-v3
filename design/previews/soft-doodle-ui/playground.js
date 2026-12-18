const themeNames = {
  'classic-green': '经典绿',
  'mist-blue': '雾蓝浮棠',
  'apricot-tea': '杏雾岩茶',
  'celadon-vine': '月藤青瓷',
  'sunset-pine': '霞梨松烟',
}

document.querySelector('.feedback-grid').insertAdjacentHTML('beforeend', '<article class="feedback-card feedback-card--loading" role="status"><span class="feedback-symbol" aria-hidden="true"></span><div><h3>正在整理</h3><p>加载中，请稍候。页面内容随后呈现。</p></div></article>')

for (const button of document.querySelectorAll('[data-theme-id]')) {
  button.addEventListener('click', () => {
    const id = button.dataset.themeId
    document.documentElement.dataset.theme = id
    for (const option of document.querySelectorAll('[data-theme-id]')) {
      option.setAttribute('aria-pressed', String(option === button))
    }
    document.getElementById('theme-note').textContent = `当前：${themeNames[id]}`
  })
}

const toast = document.getElementById('toast')
let toastTimer
function showToast(message) {
  toast.textContent = message
  toast.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toast.hidden = true }, 3500)
}
document.getElementById('feedback-trigger').addEventListener('click', () => showToast('示例记录已保存'))

const checkin = document.getElementById('checkin-button')
checkin.addEventListener('click', () => {
  const done = checkin.getAttribute('aria-pressed') !== 'true'
  checkin.setAttribute('aria-pressed', String(done))
  checkin.textContent = done ? '撤销打卡' : '完成打卡'
  showToast(done ? '示例打卡已完成' : '示例打卡已撤销')
})

const backdrop = document.getElementById('dialog-backdrop')
const opener = document.getElementById('open-dialog')
const input = document.getElementById('dialog-input')
function closeDialog() { backdrop.hidden = true; opener.focus() }
opener.addEventListener('click', () => { backdrop.hidden = false; input.focus() })
document.getElementById('close-dialog').addEventListener('click', closeDialog)
document.getElementById('cancel-dialog').addEventListener('click', closeDialog)
document.getElementById('save-dialog').addEventListener('click', () => { closeDialog(); showToast('示例内容已保存') })
backdrop.addEventListener('click', event => { if (event.target === backdrop) closeDialog() })
document.addEventListener('keydown', event => {
  if (backdrop.hidden) return
  if (event.key === 'Escape') closeDialog()
  if (event.key !== 'Tab') return
  const focusables = [...backdrop.querySelectorAll('button:not(:disabled), input')]
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
})
