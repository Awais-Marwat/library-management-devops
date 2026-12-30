#!/usr/bin/env bash
# Creates everything the project needs in one resource group. Run in Azure Cloud Shell.
# Usage: ./infra/create-azure.sh <github-owner>/<repository> <unique-suffix> [region]
# Remove everything again with: az group delete --name RG-Library-DevOps
set -euo pipefail
repo="${1:?owner/repository}"; suffix="${2:?unique suffix}"; region="${3:-eastasia}"
group=RG-Library-DevOps; app="library-$suffix"; vm=vm-library-jenkins; host="library-ci-$suffix"

az group create --name "$group" --location "$region" --output none

# 1. The application: a Linux App Service that runs our container.
az appservice plan create -g "$group" -n plan-library --is-linux --sku B1 --output none
az webapp create -g "$group" -p plan-library -n "$app" \
  --container-image-name mcr.microsoft.com/appsvc/staticsite:latest --output none
az webapp update -g "$group" -n "$app" --https-only true --output none
az webapp config set -g "$group" -n "$app" --min-tls-version 1.2 --ftps-state Disabled --always-on true \
  --generic-configurations '{"healthCheckPath": "/health"}' --output none
az webapp config appsettings set -g "$group" -n "$app" --output none \
  --settings WEBSITES_PORT=3000 PORT=3000 SEED_DEMO_DATA=true
az webapp log config -g "$group" -n "$app" --docker-container-logging filesystem --output none
app_id="$(az webapp show -g "$group" -n "$app" --query id -o tsv)"

# 2. GitHub Actions: an identity that trusts only this repository's production environment.
#    Repositories created after 15 July 2026 use subjects that contain numeric IDs.
read -r owner_id repo_id < <(curl -fsS "https://api.github.com/repos/$repo" \
  | python3 -c 'import json,sys; r=json.load(sys.stdin); print(r["owner"]["id"], r["id"])')
subject="repo:${repo%/*}@$owner_id/${repo#*/}@$repo_id:environment:production"
az identity create -g "$group" -n id-library-github --output none
az identity federated-credential create -g "$group" --identity-name id-library-github -n production \
  --issuer https://token.actions.githubusercontent.com --subject "$subject" \
  --audiences api://AzureADTokenExchange --output none
github_principal="$(az identity show -g "$group" -n id-library-github --query principalId -o tsv)"

# 3. Jenkins: a VM with its own identity. Only the web ports are open.
az vm create -g "$group" -n "$vm" --image Ubuntu2404 --size "${VM_SIZE:-Standard_B2als_v2}" \
  --admin-username azureuser --generate-ssh-keys --assign-identity '[system]' \
  --public-ip-address-dns-name "$host" --nsg-rule NONE --output none
az network nsg rule create -g "$group" --nsg-name "${vm}NSG" -n web --priority 100 \
  --access Allow --protocol Tcp --destination-port-ranges 80 443 --output none
az vm auto-shutdown -g "$group" -n "$vm" --time 1900 --output none   # midnight in Pakistan
vm_principal="$(az vm show -g "$group" -n "$vm" --query identity.principalId -o tsv)"

# 4. Each pipeline may manage this one web app and nothing else.
for principal in "$github_principal" "$vm_principal"; do
  az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal \
    --role "Website Contributor" --scope "$app_id" --output none
done

echo "APP_URL=https://$app.azurewebsites.net"
echo "RESOURCE_GROUP=$group"
echo "WEBAPP_NAME=$app"
echo "AZURE_CLIENT_ID=$(az identity show -g "$group" -n id-library-github --query clientId -o tsv)"
az account show --query '{t:tenantId,s:id}' -o tsv | awk '{print "AZURE_TENANT_ID="$1"\nAZURE_SUBSCRIPTION_ID="$2}'
echo "JENKINS_HOST=$host.$region.cloudapp.azure.com"
