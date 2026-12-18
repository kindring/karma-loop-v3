export const APP_LEGAL_INFO = {
  appName: '习惯循环',
  appEnName: 'Karma Loop',
  domain: 'karma.kindring.cn',
  androidPackageName: 'com.karmaloop.app',
  miitUrl: 'https://beian.miit.gov.cn/',
  miitLabel: '工信部 ICP/IP地址/域名信息备案管理系统',
  /**
   * 管局下发正式备案号后，直接填入此处（或通过 VITE_ICP_WEB_NUMBER / VITE_ICP_APP_NUMBER 环境变量注入），
   * 全站宣传首页、登录页底部与设置「关于」界面将自动同步更新。
   */
  icpWebNumber:
    (import.meta.env.VITE_ICP_WEB_NUMBER as string | undefined)?.trim() ||
    '湘ICP备19020103号-1',
  icpAppNumber:
    (import.meta.env.VITE_ICP_APP_NUMBER as string | undefined)?.trim() ||
    '湘ICP备19020103号-3A',
} as const
