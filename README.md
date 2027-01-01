# Library Management System with two CI/CD pipelines

A small Node.js web application that is tested, packaged with Docker and deployed to Microsoft Azure by two
independent pipelines: **Jenkins** and **GitHub Actions**. Cloud Computing semester project, Software Engineering, Group B.

## Features

| Module | What it does |
| --- | --- |
| Books | Add, list and delete books. Checks the ISBN and counts available copies. |
| Members | Add and list library members. |
| Loans | Issue and return books. Marks loans that are overdue. |
| `/health` | Reports the version and the commit that is running. |

There is no login, so use demo data only. By default the data is kept in memory and resets on every restart.

## Technologies

Node.js 24, Express, EJS, SQLite, Docker, Docker Hub, Jenkins, GitHub Actions, Azure App Service, Azure Monitor.

## Run it

With Node.js 22.13 or newer:

    npm ci
    npm test
    npm start            # http://localhost:3000

With Docker:

    docker build -t library .
    docker run -d --name library -p 8080:3000 library
    docker logs library
    docker stop library && docker rm library

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port the application listens on |
| `SEED_DEMO_DATA` | `true` | Fill an empty database with demo records |
| `DATABASE_FILE` | `:memory:` | Path of the SQLite file |

## Pipelines

| | Jenkins | GitHub Actions |
| --- | --- | --- |
| Defined in | `Jenkinsfile` | `.github/workflows/deploy.yml` |
| Starts on | Push, through a webhook | Push to `main` |
| Image tag | `jenkins-<commit>` | `actions-<commit>` |
| Azure sign-in | Managed identity of the VM | OpenID Connect |

Both call `scripts/deploy.sh` and then `scripts/verify.sh`, which waits until the site reports the new commit.

**To recover from a bad release,** start either pipeline by hand and enter the tag of a known-good image.

## Azure setup

Run `infra/create-azure.sh <owner>/<repository> <suffix>` in Azure Cloud Shell, then `jenkins/vm-setup.sh` on the VM.
Copy the printed values into the GitHub repository variables and the Jenkins global variables.
Add the Docker Hub token as the GitHub secret `DOCKERHUB_TOKEN` and as the Jenkins credential `dockerhub`.
No password, key or token belongs in this repository.
-end
