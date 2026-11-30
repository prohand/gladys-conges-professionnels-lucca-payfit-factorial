# Security policy

## Supported versions

Only the latest release of the Congés professionnels integration receives security fixes. Update
the integration from Gladys before reporting a problem.

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub: open the [Security tab](https://github.com/prohand/gladys-conges-professionnels-lucca-payfit-factorial/security)
of this repository, then **Report a vulnerability**.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is published
once users can update.

## Secrets

The integration handles API keys of HR services (Lucca, PayFit, Factorial).
They are stored in the Gladys configuration, sent only to the chosen service
(for Lucca, only to an `ilucca.net` / `ilucca.ch` address) and never written to
the logs. A way to leak one is a vulnerability: please report it as above.

## Scope

In scope: the code of this repository and the Docker image it publishes.

Out of scope: Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)) and
the third-party services and APIs this integration talks to.
