import { createI18n } from 'vue-i18n'
import enUS from './locales/en-US'
import zhCN from './locales/zh-CN'

export type SupportedLocale = 'zh-CN' | 'en-US'

const LOCALE_STORAGE_KEY = 'noxfalcon.locale'

/**
 * 解析初始界面语言，优先读取本地持久化配置，其次按浏览器语言回退。
 *
 * @return 支持的语言标识
 */
function resolveInitialLocale(): SupportedLocale {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (stored === 'zh-CN' || stored === 'en-US') {
      return stored
    }
  } catch {
    // 存储受限时忽略并回退至浏览器语言检测
  }

  return navigator.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

export const i18n = createI18n({
  legacy: false,
  locale: resolveInitialLocale(),
  fallbackLocale: 'en-US',
  messages: {
    'zh-CN': zhCN,
    'en-US': enUS,
  },
})

/**
 * 切换当前界面语言并持久化到本地存储。
 *
 * @param locale 目标语言标识
 * @return 无返回值
 */
export function setLocale(locale: SupportedLocale): void {
  i18n.global.locale.value = locale
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // 忽略受限环境下的存储写入异常
  }
}
