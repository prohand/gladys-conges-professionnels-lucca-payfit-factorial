# Congés professionnels

Your days off booked in **Lucca**, **PayFit** or **Factorial** reach Gladys Assistant: one device per employee tells whether today and tomorrow are working days or days of leave, and scene triggers fire the evening before a leave starts and before work resumes — so the alarm and the heating follow your holidays. Without an HR tool, a manual list of days off works fully locally. National public holidays (France, Alsace-Moselle, Germany, Spain) are computed locally.

_Vos congés Lucca, PayFit ou Factorial dans Gladys : chauffage et réveil s'adaptent._

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Congés professionnels** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-conges-professionnels-lucca-payfit-factorial · Open in a codespace: https://codespaces.new/prohand/gladys-conges-professionnels-lucca-payfit-factorial

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-conges-professionnels-lucca-payfit-factorial:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
