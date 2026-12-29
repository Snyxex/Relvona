pipeline {
    agent { label 'linux && podman' }

    options {
        skipDefaultCheckout(true)
        timestamps()
        disableConcurrentBuilds(abortPrevious: true)
        timeout(time: 60, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '30', artifactNumToKeepStr: '10'))
    }

    environment {
        CI_COMPOSE_FILE = 'docker-compose.ci.yml'
        CI_ENV_FILE = '.env.jenkins-ci'
    }

    stages {
        stage('Checkout') {
            options { timeout(time: 8, unit: 'MINUTES') }
            steps {
                retry(2) {
                    checkout scm
                    sh "git fetch --force --tags origin '+refs/heads/*:refs/remotes/origin/*'"
                }
            }
        }

        stage('Environment Validation') {
            steps {
                sh '''
                    set +x
                    set -eu
                    podman version
                    podman info --format '{{.Host.Security.Rootless}}'
                    podman compose version
                    printf 'Commit: %s\n' "$(git rev-parse HEAD)"
                    printf 'Branch: %s\n' "${BRANCH_NAME:-detached}"
                    printf 'Build: %s\n' "${BUILD_NUMBER}"
                    umask 077
                    random_value() { tr -d '-' < /proc/sys/kernel/random/uuid; }
                    project_suffix="$(git rev-parse --short=12 HEAD | tr '[:upper:]' '[:lower:]')"
                    postgres_password="ci-$(random_value)"
                    app_password="ci-$(random_value)"
                    object_access="CI$(random_value | tr '[:lower:]' '[:upper:]')"
                    object_secret="ci-$(random_value)$(random_value)"
                    {
                      printf 'COMPOSE_PROJECT_NAME=relvona-ci-%s-%s-%s\n' "${BUILD_NUMBER}" "${EXECUTOR_NUMBER:-0}" "${project_suffix}"
                      printf 'CI_UID=%s\n' "$(id -u)"
                      printf 'CI_GID=%s\n' "$(id -g)"
                      printf 'POSTGRES_DB=ai_support_db\n'
                      printf 'POSTGRES_USER=postgres\n'
                      printf 'POSTGRES_PASSWORD=%s\n' "${postgres_password}"
                      printf 'DATABASE_ADMIN_URL=postgresql://postgres:%s@postgres:5432/ai_support_db\n' "${postgres_password}"
                      printf 'DATABASE_URL=postgresql://supportai_app:%s@postgres:5432/ai_support_db\n' "${app_password}"
                      printf 'DATABASE_APP_USER=supportai_app\n'
                      printf 'DATABASE_APP_PASSWORD=%s\n' "${app_password}"
                      printf 'BETTER_AUTH_SECRET=%s\n' "$(random_value)$(random_value)"
                      printf 'ENCRYPTION_SECRET_CURRENT=%s\n' "$(random_value)$(random_value)"
                      printf 'WIDGET_SESSION_SECRET=%s\n' "$(random_value)$(random_value)"
                      printf 'VISITOR_IDENTITY_SECRET=%s\n' "$(random_value)$(random_value)"
                      printf 'PORTAL_TOKEN_SECRET=%s\n' "$(random_value)$(random_value)"
                      printf 'METRICS_TOKEN=%s\n' "$(random_value)"
                      printf 'OBJECT_STORAGE_ACCESS_KEY=%s\n' "${object_access}"
                      printf 'OBJECT_STORAGE_SECRET_KEY=%s\n' "${object_secret}"
                      printf 'OBJECT_STORAGE_REGION=us-east-1\n'
                      printf 'NEXT_PUBLIC_API_URL=http://backend:8080/api/v1\n'
                      printf 'INFISICAL_TOKEN=ci-not-used\n'
                      printf 'INFISICAL_PROJECT_ID=ci-not-used\n'
                      printf 'OBJECT_STORAGE_PUBLIC_ENDPOINT=https://objects.invalid\n'
                      printf 'OBJECT_STORAGE_CORS_ALLOWED_ORIGINS=https://frontend.invalid\n'
                    } > "${CI_ENV_FILE}"
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" config --quiet
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci sh -lc 'node --version && npm --version && git --version'
                '''
            }
        }

        stage('Install Dependencies') {
            options { timeout(time: 12, unit: 'MINUTES') }
            steps {
                sh '''
                    set -eu
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci sh -lc \
                      'npm ci && npx turbo run build --filter=@relvona/contracts'
                '''
            }
        }

        stage('Quality Checks') {
            parallel {
                stage('Backend Typecheck') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npx turbo run typecheck --filter=relvona-backend'
                    }
                }
                stage('Backend Lint') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npx turbo run lint --filter=relvona-backend'
                    }
                }
                stage('Frontend Typecheck') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npx turbo run typecheck --filter=frontend'
                    }
                }
                stage('Frontend Full Lint') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npx turbo run lint --filter=frontend'
                    }
                }
                stage('Frontend Lint') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps -e CHANGE_TARGET="${CHANGE_TARGET:-}" ci npm --prefix apps/frontend run lint:ci'
                    }
                }
                stage('Frontend Format') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps -e CHANGE_TARGET="${CHANGE_TARGET:-}" ci npm --prefix apps/frontend run format:ci'
                    }
                }
            }
        }

        stage('Build') {
            parallel {
                stage('Backend Build') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npx turbo run build --filter=relvona-backend...'
                    }
                }
                stage('Frontend Build') {
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npx turbo run build --filter=frontend...'
                    }
                }
            }
        }

        stage('Test Infrastructure') {
            options { timeout(time: 12, unit: 'MINUTES') }
            steps {
                sh '''
                    set -eu
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" up -d --wait postgres redis rustfs
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci node -e \
                      "let attempts=0; const wait=async()=>{ try { await fetch('http://rustfs:9000'); console.log('RustFS is reachable'); } catch(error) { if (++attempts >= 30) throw error; await new Promise(resolve=>setTimeout(resolve,1000)); return wait(); } }; wait().catch(error=>{ console.error(error); process.exit(1); });"
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm ci sh -lc \
                      'DATABASE_URL="$DATABASE_ADMIN_URL" npm --prefix apps/backend run db:migrate'
                '''
            }
        }

        stage('Tests') {
            stages {
                stage('Unit, AI and Security') {
                    parallel {
                        stage('Unit Tests') {
                            steps {
                                sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/backend run test:ci:unit'
                            }
                        }
                        stage('AI Engine Tests') {
                            options { timeout(time: 12, unit: 'MINUTES') }
                            steps {
                                sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/backend run test:ci:ai'
                            }
                        }
                        stage('Frontend UI Utility Tests') {
                            steps {
                                sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/frontend run test:ui-utils'
                            }
                        }
                        stage('Security Tests') {
                            steps {
                                sh '''
                                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/backend run test:ci:security
                                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/frontend run test:security
                                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/frontend run test:security:integration
                                '''
                            }
                        }
                    }
                }
                stage('Integration Tests') {
                    options { timeout(time: 20, unit: 'MINUTES') }
                    steps {
                        sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/backend run test:ci:integration'
                    }
                }
            }
        }

        stage('PipeX Validation') {
            steps {
                sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm --prefix apps/backend run test:pipex'
            }
        }

        stage('Orbis Compatibility') {
            steps {
                sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci node apps/backend/scripts/check-orbis-compat.mjs'
            }
        }

        stage('Dependency Audit') {
            steps {
                sh 'podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci npm audit --audit-level=high'
            }
        }

        stage('License Compliance') {
            steps {
                sh '''
                    test -f LICENSE
                    test -f NOTICE
                    test -f THIRD-PARTY-NOTICES.md
                '''
            }
        }

        stage('Secret Scan') {
            options { timeout(time: 10, unit: 'MINUTES') }
            steps {
                sh '''
                    podman run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges \
                      --tmpfs /tmp:rw,noexec,nosuid,size=64m --volume "${PWD}:/repo:ro" \
                      docker.io/zricethezav/gitleaks@sha256:cdbb7c955abce02001a9f6c9f602fb195b7fadc1e812065883f695d1eeaba854 \
                      detect --source=/repo --config=/repo/.gitleaks.toml --gitleaks-ignore-path=/repo/.gitleaksignore --log-opts=--all --redact --verbose --no-banner
                '''
            }
        }

        stage('Compose Validation') {
            options { timeout(time: 20, unit: 'MINUTES') }
            steps {
                sh '''
                    set -eu
                    podman compose --env-file "${CI_ENV_FILE}" -f docker-compose.yml config --quiet
                    LOCAL_ENV_FILE="${CI_ENV_FILE}" podman compose --env-file "${CI_ENV_FILE}" -f docker-compose.local.yml config --quiet
                    podman compose --env-file "${CI_ENV_FILE}" -f docker-compose.prod.yml config --quiet
                    if ! podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" up -d --build --wait backend frontend; then
                        echo "Compose startup failed. Backend/frontend state:"
                        podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" ps -a || true
                        echo "Backend startup errors (redacted):"
                        podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" logs --no-color --tail=100 backend 2>&1 |
                            awk '{ if (tolower($0) ~ /password|secret|token|authorization|api.key|postgres:|postgresql:|redis:|credential/) print "[REDACTED: sensitive diagnostic line]"; else print $0 }' || true
                        exit 1
                    fi
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" run --rm --no-deps ci node -e \
                      "Promise.all([fetch('http://backend:8080/health/live'), fetch('http://backend:8080/health/ready'), fetch('http://frontend:3000')]).then(rs => { if (rs.some(r => !r.ok)) process.exit(1); console.log('Backend and frontend smoke checks passed'); }).catch(error => { console.error(error); process.exit(1); })"
                '''
            }
        }

        stage('Browser E2E & CSP') {
            options { timeout(time: 15, unit: 'MINUTES') }
            steps {
                sh '''
                    set -eu
                    mkdir -p artifacts
                    podman run --rm --userns=keep-id --shm-size=1g \
                      -v "${PWD}:/work" -w /work/apps/frontend \
                      -e CI=true \
                      -e HOME=/tmp \
                      docker.io/mcr.microsoft.com/playwright:v1.65.2-noble \
                      npx playwright test --project=chromium --project=firefox --project=webkit --project=mobile-chrome --project=tablet
                '''
            }
        }

        stage('Container Vulnerability Scan & SBOM') {
            options { timeout(time: 20, unit: 'MINUTES') }
            steps {
                sh '''
                    set -eu
                    mkdir -p artifacts
                    git_sha=$(git rev-parse HEAD)
                    short_sha=$(git rev-parse --short=8 HEAD)
                    podman build --format oci --build-arg GIT_COMMIT="${git_sha}" -f apps/backend/Dockerfile -t "relvona-backend:${short_sha}" .
                    podman build --format oci --build-arg GIT_COMMIT="${git_sha}" --build-arg NEXT_PUBLIC_API_URL="http://backend:8080/api/v1" -f apps/frontend/Dockerfile -t "relvona-frontend:${short_sha}" .

                    CID=$(podman run -d --read-only --cap-drop=ALL --security-opt no-new-privileges:true --tmpfs /tmp:rw,noexec,nosuid,size=64m -p 127.0.0.1:13000:3000 -e NEXT_PUBLIC_API_URL=http://127.0.0.1:8080/api/v1 "relvona-frontend:${short_sha}")
                    trap "podman rm -f $CID >/dev/null 2>&1 || true" EXIT
                    READY=0
                    for i in $(seq 1 20); do
                        if curl -sf http://127.0.0.1:13000/ >/dev/null; then
                            READY=1
                            break
                        fi
                        sleep 1
                    done
                    if [ "$READY" -ne 1 ]; then
                        podman logs "$CID" || true
                        exit 1
                    fi
                    podman stop -t 10 "$CID"

                    scan_dir=$(mktemp -d)
                    trap 'rm -rf "$scan_dir"' EXIT
                    trivy_cache="${HOME:-/var/lib/jenkins-agent}/.cache/trivy"
                    mkdir -p "$trivy_cache" 2>/dev/null || trivy_cache="/tmp/relvona-trivy-cache"
                    mkdir -p "$trivy_cache"

                    for svc in backend frontend; do
                        podman save --format docker-archive -o "${scan_dir}/${svc}.tar" "relvona-${svc}:${short_sha}"
                        podman run --rm --userns=keep-id \
                          -v "${scan_dir}:/scan" \
                          -v "${trivy_cache}:/tmp/trivy-cache" \
                          -e HOME=/tmp \
                          -e TRIVY_CACHE_DIR=/tmp/trivy-cache \
                          docker.io/aquasec/trivy:latest image --input "/scan/${svc}.tar" --scanners vuln --severity HIGH,CRITICAL --exit-code 1
                        podman run --rm --userns=keep-id \
                          -v "${scan_dir}:/scan" \
                          -v "${trivy_cache}:/tmp/trivy-cache" \
                          -e HOME=/tmp \
                          -e TRIVY_CACHE_DIR=/tmp/trivy-cache \
                          docker.io/aquasec/trivy:latest image --input "/scan/${svc}.tar" --format cyclonedx --output "/scan/sbom-${svc}.cdx.json"
                        test -s "${scan_dir}/sbom-${svc}.cdx.json"
                        mv "${scan_dir}/sbom-${svc}.cdx.json" "artifacts/sbom-${svc}.cdx.json"
                    done
                '''
            }
        }

        stage('Artifacts') {
            steps {
                sh '''
                    set -eu
                    mkdir -p artifacts
                    tar -czf artifacts/relvona-backend.tgz package.json package-lock.json packages/contracts/dist packages/contracts/package.json apps/backend/dist apps/backend/package.json
                    tar -czf artifacts/relvona-frontend.tgz package.json package-lock.json apps/frontend/.next/standalone apps/frontend/.next/static apps/frontend/public apps/frontend/package.json
                    podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" images --format json > artifacts/docker-images.json
                    git_sha=$(git rev-parse HEAD)
                    sbom_be_sha=$(sha256sum artifacts/sbom-backend.cdx.json | awk '{print $1}')
                    sbom_fe_sha=$(sha256sum artifacts/sbom-frontend.cdx.json | awk '{print $1}')
                    cat > artifacts/provenance.json <<EOF
{
  "_type": "https://in-toto.io/Statement/v1",
  "predicateType": "https://slsa.dev/provenance/v1",
  "subject": [
    { "name": "artifacts/sbom-backend.cdx.json", "digest": { "sha256": "${sbom_be_sha}" } },
    { "name": "artifacts/sbom-frontend.cdx.json", "digest": { "sha256": "${sbom_fe_sha}" } }
  ],
  "predicate": {
    "buildDefinition": {
      "buildType": "https://relvona.snyxe.de/jenkins/podman-oci/v1",
      "externalParameters": { "revision": "${git_sha}" }
    },
    "runDetails": {
      "builder": { "id": "${BUILD_URL:-jenkins-local}" }
    }
  }
}
EOF
                    (cd artifacts && sha256sum relvona-backend.tgz relvona-frontend.tgz sbom-backend.cdx.json sbom-frontend.cdx.json provenance.json > SHA256SUMS)
                '''
                junit allowEmptyResults: true, testResults: 'artifacts/playwright-junit.xml'
                archiveArtifacts artifacts: 'artifacts/**', fingerprint: true, onlyIfSuccessful: true
            }
        }
    }

    post {
        always {
            script {
                if (getContext(hudson.FilePath) != null) {
                    sh '''
                if [ -f "${CI_ENV_FILE}" ]; then
                  podman compose --env-file "${CI_ENV_FILE}" -f "${CI_COMPOSE_FILE}" down --volumes --remove-orphans --rmi local || true
                fi
            '''
                    deleteDir()
                } else {
                    echo 'Skipping workspace cleanup: no agent workspace was allocated.'
                }
            }
        }
    }
}
