export default {
  projectName: "harness-template",
  portless: {
    proxyPort: 1355,
    portRange: 1000,
  },
  app: {
    name: "app",
    basePort: 3000,
    portRange: 1000,
  },
  web: {
    name: "web",
    basePort: 7000,
    portRange: 1000,
  },
  api: {
    name: "api",
    basePort: 4000,
    portRange: 1000,
  },
  email: {
    name: "email",
    basePort: 6000,
    portRange: 1000,
  },
  studio: {
    name: "studio",
    basePort: 5000,
    portRange: 1000,
  },
  postgres: {
    databasePrefix: "harness",
  },
}
