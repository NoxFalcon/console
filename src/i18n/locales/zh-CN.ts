export default {
  app: {
    name: 'NoxFalcon Console',
  },
  nav: {
    overview: '概览',
    devices: '设备',
    settings: '设置',
    logout: '退出登录',
  },
  devices: {
    title: '设备',
  },
  settings: {
    title: '设置',
    credentials: {
      title: '账户凭据',
      description: '按需更新用户名或密码（留空则保持不变），保存后所有既有会话将失效。',
      currentPasswordLabel: '当前密码',
      currentPasswordPlaceholder: '输入当前密码',
      newUsernameLabel: '新用户名',
      newUsernamePlaceholder: '留空则保持不变',
      newPasswordLabel: '新密码',
      newPasswordPlaceholder: '至少 8 位，留空则保持不变',
      submit: '保存更改',
      submitting: '保存中...',
      currentPasswordRequired: '请输入当前密码',
      atLeastOneRequired: '新用户名与新密码不能同时为空',
      passwordTooShort: '新密码长度不能少于 8 位',
    },
  },
  auth: {
    login: {
      title: '登录控制台',
      apiEndpointLabel: '后端地址',
      apiEndpointPlaceholder: 'http://localhost:8080',
      usernameLabel: '用户名',
      usernamePlaceholder: '输入用户名',
      passwordLabel: '密码',
      passwordPlaceholder: '输入密码',
      submit: '登录',
      submitting: '登录中...',
      usernameRequired: '请输入用户名',
      passwordRequired: '请输入密码',
    },
  },
}
