export default {
  app: {
    name: 'NoxFalcon Console',
  },
  nav: {
    overview: 'Overview',
    settings: 'Settings',
    logout: 'Sign out',
  },
  settings: {
    title: 'Settings',
    credentials: {
      title: 'Account Credentials',
      description:
        'Update your username or password (leave blank to keep unchanged). Saving invalidates all active sessions.',
      currentPasswordLabel: 'Current Password',
      currentPasswordPlaceholder: 'Enter current password',
      newUsernameLabel: 'New Username',
      newUsernamePlaceholder: 'Leave blank to keep unchanged',
      newPasswordLabel: 'New Password',
      newPasswordPlaceholder: 'At least 8 characters, or leave blank',
      submit: 'Save Changes',
      submitting: 'Saving...',
      currentPasswordRequired: 'Current password is required',
      atLeastOneRequired: 'Provide a new username or a new password',
      passwordTooShort: 'New password must be at least 8 characters',
    },
  },
  auth: {
    login: {
      title: 'Sign in',
      apiEndpointLabel: 'API Endpoint',
      apiEndpointPlaceholder: 'http://localhost:8080',
      usernameLabel: 'Username',
      usernamePlaceholder: 'Enter username',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter password',
      submit: 'Sign in',
      submitting: 'Signing in...',
      usernameRequired: 'Username is required',
      passwordRequired: 'Password is required',
    },
  },
}
