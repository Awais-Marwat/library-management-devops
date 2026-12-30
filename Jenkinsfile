// Global variables, set in Manage Jenkins > System:
//   DOCKER_IMAGE, RESOURCE_GROUP, WEBAPP_NAME, APP_URL
// Credential, set in Manage Jenkins > Credentials:
//   dockerhub (username and access token)
pipeline {
  agent any
  options {
    timestamps()
    disableConcurrentBuilds()
    skipDefaultCheckout()
    timeout(time: 30, unit: 'MINUTES')
  }
  triggers { githubPush() }
  parameters {
    string(name: 'RESTORE_TAG', defaultValue: '',
      description: 'Leave empty for a normal build. To recover, enter a known-good image tag.')
  }
  stages {
    stage('Checkout') {
      steps {
        checkout scm
        script {
          def restore = params.RESTORE_TAG?.trim() ?: ''
          if (restore && !(restore ==~ /(jenkins|actions)-[0-9a-f]{40}/)) {
            error('RESTORE_TAG must look like jenkins-<commit> or actions-<commit>')
          }
          env.RESTORING = restore ? 'yes' : 'no'
          env.TAG = restore ?: 'jenkins-' + sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
          env.COMMIT = env.TAG.substring(env.TAG.lastIndexOf('-') + 1)
        }
      }
    }
    stage('Install dependencies') {
      when { environment name: 'RESTORING', value: 'no' }
      steps { sh 'npm ci' }
    }
    stage('Build') {
      when { environment name: 'RESTORING', value: 'no' }
      steps { sh 'npm run check' }
    }
    stage('Test') {
      when { environment name: 'RESTORING', value: 'no' }
      steps {
        sh '''
          mkdir -p reports
          npm test -- --test-reporter=spec --test-reporter-destination=stdout \
                      --test-reporter=junit --test-reporter-destination=reports/tests.xml
        '''
      }
      post { always { junit allowEmptyResults: true, testResults: 'reports/tests.xml' } }
    }
    stage('Docker build') {
      when { environment name: 'RESTORING', value: 'no' }
      steps {
        sh 'docker build --build-arg GIT_SHA="$COMMIT" --build-arg BUILT_BY=Jenkins -t "$DOCKER_IMAGE:$TAG" .'
      }
    }
    stage('Publish image') {
      when { environment name: 'RESTORING', value: 'no' }
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub',
            usernameVariable: 'HUB_USER', passwordVariable: 'HUB_TOKEN')]) {
          sh '''
            echo "$HUB_TOKEN" | docker login -u "$HUB_USER" --password-stdin
            docker push "$DOCKER_IMAGE:$TAG"
          '''
        }
      }
      post { always { sh 'docker logout' } }
    }
    stage('Deploy to Azure') {
      steps {
        // The VM signs in with its managed identity, so no Azure password exists.
        sh '''
          az login --identity --output none
          IMAGE="$DOCKER_IMAGE:$TAG" ./scripts/deploy.sh
        '''
      }
    }
    stage('Verify') {
      steps { sh './scripts/verify.sh "$APP_URL" "$COMMIT"' }
    }
  }
  post {
    success { echo "Running on Azure: ${env.TAG}" }
    failure { echo 'Pipeline failed. Open the first red stage and read its log.' }
    cleanup { sh 'docker image prune -f || true' }
  }
}
