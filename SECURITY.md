# Security

## Reporting a vulnerability

Report security issues through https://mibuki.dev/support with a short description and steps to reproduce. Please do not open a public issue or a public pull request with exploit details.

This is a small project maintained by Mibuki. Reports are read and answered as time allows. There is no bug bounty.

## What the server does

- It binds to `127.0.0.1` or `::1` only. To reach it from a phone, put it behind Tailscale Serve.
- Every request goes through the device gate in `server/accessGate.mjs`. Through Tailscale, it checks that the request comes from the owner's Tailscale login, that the connecting device is allowed by `~/.config/orca-bot-chat/access.json`, and that state-changing POST requests match the public origin with a JSON content type.
- Orca is reached over an encrypted WebSocket (`x25519 + xsalsa20poly1305`) using the Orca pairing file. Treat `pairing.json` as a secret.
- Usage API keys stay on the server. Keys and email addresses are removed before the response reaches the browser.
- The files the server reads and where it sends data are listed in the README: [What it reads, and where it sends it](README.md#what-it-reads-and-where-it-sends-it) ([Japanese](README.ja.md)).

## What is out of scope

- Vulnerabilities in Orca itself. Report them to the Orca project.
- Vulnerabilities in the provider APIs that the usage view calls.
- Issues that require access to the owner's machine, Tailscale account, Orca pairing file or API keys.
