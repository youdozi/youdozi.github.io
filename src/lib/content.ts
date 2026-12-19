import { createHash } from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {checkTechnicalPublications} from '../../scripts/technical-publication.mjs';
import extraText from './localized-ui.json' with {type:'json'};
import {nativeLanguages,translationLanguages,localeInfo,type Language,type NativeLanguage} from './locales';
import {translatedEdition,validateTranslationSource} from './translation-schema';
import * as pqRoadmapKo from '../content/renewal-updates/cloudflare-post-quantum-authentication-roadmap-ko.md';
import * as pqRoadmapEn from '../content/renewal-updates/cloudflare-post-quantum-authentication-roadmap-en.md';
import * as runtimeContextKo from '../content/renewal-updates/dynatrace-github-runtime-alert-context-ko.md';
import * as runtimeContextEn from '../content/renewal-updates/dynatrace-github-runtime-alert-context-en.md';
import * as orgAssessmentKo from '../content/renewal-updates/github-code-security-risk-assessment-ko.md';
import * as orgAssessmentEn from '../content/renewal-updates/github-code-security-risk-assessment-en.md';
import * as springBoot42Ko from '../content/renewal-updates/spring-boot-42-ko.md';
import * as springBoot42En from '../content/renewal-updates/spring-boot-42-en.md';
import * as springBootAiKo from '../content/renewal-updates/spring-boot-and-ai-platform-baselines-ko.md';
import * as springBootAiEn from '../content/renewal-updates/spring-boot-and-ai-platform-baselines-en.md';
import * as costCenterBudgetsKo from '../content/renewal-updates/cost-center-user-budgets-and-membership-ko.md';
import * as costCenterBudgetsEn from '../content/renewal-updates/cost-center-user-budgets-and-membership-en.md';
import * as codeqlModelsKo from '../content/renewal-updates/codeql-sanitizer-and-validator-models-ko.md';
import * as codeqlModelsEn from '../content/renewal-updates/codeql-sanitizer-and-validator-models-en.md';
import * as copilotRetirementKo from '../content/renewal-updates/copilot-grok-code-fast-retirement-ko.md';
import * as copilotRetirementEn from '../content/renewal-updates/copilot-grok-code-fast-retirement-en.md';
import * as azureAutofixKo from '../content/renewal-updates/azure-devops-autofix-preview-and-billing-ko.md';
import * as azureAutofixEn from '../content/renewal-updates/azure-devops-autofix-preview-and-billing-en.md';
import * as aiScanKo from '../content/renewal-updates/ai-code-scanning-preview-and-general-availability-ko.md';
import * as aiScanEn from '../content/renewal-updates/ai-code-scanning-preview-and-general-availability-en.md';
import * as buildkiteSecretsKo from '../content/renewal-updates/buildkite-scoped-secrets-and-validation-ko.md';
import * as buildkiteSecretsEn from '../content/renewal-updates/buildkite-scoped-secrets-and-validation-en.md';
import * as cloudflareWafKo from '../content/renewal-updates/cloudflare-waf-response-rule-limits-ko.md';
import * as cloudflareWafEn from '../content/renewal-updates/cloudflare-waf-response-rule-limits-en.md';
import * as cncfKusariKo from '../content/renewal-updates/cncf-kusari-supply-chain-review-ko.md';
import * as cncfKusariEn from '../content/renewal-updates/cncf-kusari-supply-chain-review-en.md';
import * as kubernetesAdmissionKo from '../content/renewal-updates/kubernetes-1-36-admission-and-user-namespaces-ko.md';
import * as kubernetesAdmissionEn from '../content/renewal-updates/kubernetes-1-36-admission-and-user-namespaces-en.md';
import * as copilotCloudMultipliersKo from '../content/renewal-updates/copilot-cloud-agent-model-multipliers-ko.md';
import * as copilotCloudMultipliersEn from '../content/renewal-updates/copilot-cloud-agent-model-multipliers-en.md';
import * as microsoftMdashKo from '../content/renewal-updates/microsoft-mdash-preview-and-model-ensemble-ko.md';
import * as microsoftMdashEn from '../content/renewal-updates/microsoft-mdash-preview-and-model-ensemble-en.md';
import * as advancedSecurityBudgetKo from '../content/renewal-updates/github-advanced-security-hard-budget-limits-ko.md';
import * as advancedSecurityBudgetEn from '../content/renewal-updates/github-advanced-security-hard-budget-limits-en.md';
import * as starletteBadHostKo from '../content/renewal-updates/badhost-starlette-authorization-and-proxy-conditions-ko.md';
import * as starletteBadHostEn from '../content/renewal-updates/badhost-starlette-authorization-and-proxy-conditions-en.md';
import * as trackingSchemaDeliveryKo from '../content/renewal-updates/tracking-service-schemas-and-delivery-ko.md';
import * as trackingSchemaDeliveryEn from '../content/renewal-updates/tracking-service-schemas-and-delivery-en.md';
import * as netscalerOriginControlsKo from '../content/renewal-updates/netscaler-patching-and-origin-controls-ko.md';
import * as netscalerOriginControlsEn from '../content/renewal-updates/netscaler-patching-and-origin-controls-en.md';
import * as emudhraTrustReviewKo from '../content/renewal-updates/emudhra-certificate-trust-review-ko.md';
import * as emudhraTrustReviewEn from '../content/renewal-updates/emudhra-certificate-trust-review-en.md';
import * as claudeBenchmarkKo from '../content/renewal-updates/claude-code-language-benchmark-conditions-ko.md';
import * as claudeBenchmarkEn from '../content/renewal-updates/claude-code-language-benchmark-conditions-en.md';
import * as gptRetirementCorrectionsKo from '../content/renewal-updates/copilot-gpt-retirement-date-corrections-ko.md';
import * as gptRetirementCorrectionsEn from '../content/renewal-updates/copilot-gpt-retirement-date-corrections-en.md';
import * as gpt41RetirementKo from '../content/renewal-updates/copilot-gpt-4-1-retirement-ko.md';
import * as gpt41RetirementEn from '../content/renewal-updates/copilot-gpt-4-1-retirement-en.md';
import * as sonnet4RetirementKo from '../content/renewal-updates/copilot-claude-sonnet-4-retirement-ko.md';
import * as sonnet4RetirementEn from '../content/renewal-updates/copilot-claude-sonnet-4-retirement-en.md';
import * as grokRetirementConfirmationKo from '../content/renewal-updates/copilot-grok-code-fast-retirement-confirmation-ko.md';
import * as grokRetirementConfirmationEn from '../content/renewal-updates/copilot-grok-code-fast-retirement-confirmation-en.md';
import * as codeReviewExceptionKo from '../content/renewal-updates/copilot-model-retirement-and-code-review-exception-ko.md';
import * as codeReviewExceptionEn from '../content/renewal-updates/copilot-model-retirement-and-code-review-exception-en.md';
import * as dependabotRetentionKo from '../content/renewal-updates/dependabot-alert-retention-and-archives-ko.md';
import * as dependabotRetentionEn from '../content/renewal-updates/dependabot-alert-retention-and-archives-en.md';
import * as geminiRetirementKo from '../content/renewal-updates/copilot-gemini-retirement-and-alternatives-ko.md';
import * as geminiRetirementEn from '../content/renewal-updates/copilot-gemini-retirement-and-alternatives-en.md';
import * as copyFailKo from '../content/renewal-updates/cloudflare-copy-fail-response-ko.md';
import * as copyFailEn from '../content/renewal-updates/cloudflare-copy-fail-response-en.md';
import * as metisKo from '../content/renewal-updates/arm-metis-repository-context-ko.md';
import * as metisEn from '../content/renewal-updates/arm-metis-repository-context-en.md';
import * as athenaKo from '../content/renewal-updates/athena-coalition-and-disclosure-conditions-ko.md';
import * as athenaEn from '../content/renewal-updates/athena-coalition-and-disclosure-conditions-en.md';
import * as gitlabKo from '../content/renewal-updates/gitlab-security-features-and-upgrade-prerequisites-ko.md';
import * as gitlabEn from '../content/renewal-updates/gitlab-security-features-and-upgrade-prerequisites-en.md';
import * as copilotCreditsKo from '../content/renewal-updates/copilot-credit-pools-and-additional-spending-ko.md';
import * as copilotCreditsEn from '../content/renewal-updates/copilot-credit-pools-and-additional-spending-en.md';
import * as npmPolicyKo from '../content/renewal-updates/npm-installation-defaults-and-token-restrictions-ko.md';
import * as npmPolicyEn from '../content/renewal-updates/npm-installation-defaults-and-token-restrictions-en.md';
import * as regionalFailoverKo from '../content/renewal-updates/multi-region-replication-and-failover-trade-offs-ko.md';
import * as regionalFailoverEn from '../content/renewal-updates/multi-region-replication-and-failover-trade-offs-en.md';
import * as inferenceCostKo from '../content/renewal-updates/cloudflare-inference-cost-optimization-ko.md';
import * as inferenceCostEn from '../content/renewal-updates/cloudflare-inference-cost-optimization-en.md';
import * as phpWafKo from '../content/renewal-updates/php-patching-and-waf-protection-ko.md';
import * as phpWafEn from '../content/renewal-updates/php-patching-and-waf-protection-en.md';
import * as springBootNetworkKo from '../content/renewal-updates/spring-boot-client-network-and-telemetry-ko.md';
import * as springBootNetworkEn from '../content/renewal-updates/spring-boot-client-network-and-telemetry-en.md';
import * as timeSeriesIdentityKo from '../content/renewal-updates/time-series-identity-and-cardinality-ko.md';
import * as timeSeriesIdentityEn from '../content/renewal-updates/time-series-identity-and-cardinality-en.md';
import * as workersProfilingKo from '../content/renewal-updates/workers-on-demand-profiling-ko.md';
import * as workersProfilingEn from '../content/renewal-updates/workers-on-demand-profiling-en.md';
import * as springSecurityReleasesKo from '../content/renewal-updates/spring-security-releases-and-support-ko.md';
import * as springSecurityReleasesEn from '../content/renewal-updates/spring-security-releases-and-support-en.md';
import * as springSecurityTriageKo from '../content/renewal-updates/spring-security-report-triage-ko.md';
import * as springSecurityTriageEn from '../content/renewal-updates/spring-security-report-triage-en.md';
import * as awsFinOpsScopeKo from '../content/renewal-updates/aws-finops-agent-preview-scope-ko.md';
import * as awsFinOpsScopeEn from '../content/renewal-updates/aws-finops-agent-preview-scope-en.md';
import * as aiSecurityIdentityKo from '../content/renewal-updates/ai-security-panel-identity-and-testing-ko.md';
import * as aiSecurityIdentityEn from '../content/renewal-updates/ai-security-panel-identity-and-testing-en.md';
import * as cloudflareMcpIdentityKo from '../content/renewal-updates/cloudflare-mcp-identity-and-governance-ko.md';
import * as cloudflareMcpIdentityEn from '../content/renewal-updates/cloudflare-mcp-identity-and-governance-en.md';
import * as thirdPartyAgentValidationKo from '../content/renewal-updates/third-party-coding-agent-security-validation-ko.md';
import * as thirdPartyAgentValidationEn from '../content/renewal-updates/third-party-coding-agent-security-validation-en.md';
import * as securityInsightsBatchingKo from '../content/renewal-updates/security-insights-batching-and-adaptive-scheduling-ko.md';
import * as securityInsightsBatchingEn from '../content/renewal-updates/security-insights-batching-and-adaptive-scheduling-en.md';
import * as windowsAgentContainmentKo from '../content/renewal-updates/windows-agent-containment-and-audit-mode-ko.md';
import * as windowsAgentContainmentEn from '../content/renewal-updates/windows-agent-containment-and-audit-mode-en.md';
import * as argoCdRcSecurityKo from '../content/renewal-updates/argo-cd-release-candidate-security-configuration-ko.md';
import * as argoCdRcSecurityEn from '../content/renewal-updates/argo-cd-release-candidate-security-configuration-en.md';
import * as aiSecurityCourseScopeKo from '../content/renewal-updates/ai-security-course-announcement-scope-ko.md';
import * as aiSecurityCourseScopeEn from '../content/renewal-updates/ai-security-course-announcement-scope-en.md';
import * as cloudSecurityPodcastIsolationKo from '../content/renewal-updates/cloud-security-podcast-isolation-and-learning-ko.md';
import * as cloudSecurityPodcastIsolationEn from '../content/renewal-updates/cloud-security-podcast-isolation-and-learning-en.md';
import * as innersourceRemediationKo from '../content/renewal-updates/innersource-advisories-and-remediation-ko.md';
import * as innersourceRemediationEn from '../content/renewal-updates/innersource-advisories-and-remediation-en.md';
import * as copilotRiskAssessmentKo from '../content/renewal-updates/copilot-risk-assessment-context-ko.md';
import * as copilotRiskAssessmentEn from '../content/renewal-updates/copilot-risk-assessment-context-en.md';
import * as cloudflareSecurityOverviewKo from '../content/renewal-updates/cloudflare-security-overview-scope-ko.md';
import * as cloudflareSecurityOverviewEn from '../content/renewal-updates/cloudflare-security-overview-scope-en.md';
import * as githubAdvisorySearchKo from '../content/renewal-updates/github-security-advisory-search-ko.md';
import * as githubAdvisorySearchEn from '../content/renewal-updates/github-security-advisory-search-en.md';
import * as teamcityOnPremisesAdvisoryKo from '../content/renewal-updates/teamcity-on-premises-security-advisory-ko.md';
import * as teamcityOnPremisesAdvisoryEn from '../content/renewal-updates/teamcity-on-premises-security-advisory-en.md';
import * as copilotCliSecurityReviewKo from '../content/renewal-updates/copilot-cli-security-review-preview-ko.md';
import * as copilotCliSecurityReviewEn from '../content/renewal-updates/copilot-cli-security-review-preview-en.md';
import * as copilotAppSecurityReviewKo from '../content/renewal-updates/copilot-app-security-review-preview-ko.md';
import * as copilotAppSecurityReviewEn from '../content/renewal-updates/copilot-app-security-review-preview-en.md';
export {localeInfo,translationLanguages};
export type {Language,NativeLanguage};
import { getCollection, type CollectionEntry } from 'astro:content';
export const languages = nativeLanguages;
export const SITE = "youdozi's memory";
// Keep article updates alongside the original editions pinned by translation review records.
const supplements = import.meta.glob<import('astro').MarkdownInstance<{updatedAt: string}>>(
  ['../content/renewal-supplements/*.md', '../content/article-supplements/*.md'], {eager: true}
);

export const renewalUpdates: Record<string, {
  updatedAt: string;
  editions: Partial<Record<NativeLanguage, typeof springBoot42Ko>>;
  sources?: readonly string[];
}> = {
  'fb47d93f2cc47316': {
    updatedAt: pqRoadmapKo.frontmatter.updatedAt,
    editions: {ko: pqRoadmapKo, en: pqRoadmapEn},
  },
  '87db18d4899cc26c': {
    updatedAt: runtimeContextKo.frontmatter.updatedAt,
    editions: {ko: runtimeContextKo, en: runtimeContextEn},
  },
  'b4cc1e300a7d9c1b': {
    updatedAt: orgAssessmentKo.frontmatter.updatedAt,
    editions: {ko: orgAssessmentKo, en: orgAssessmentEn},
  },
  '568305543e6754fa': {
    updatedAt: springBoot42Ko.frontmatter.updatedAt,
    editions: {ko: springBoot42Ko, en: springBoot42En},
  },
  '9d263cda22c982a1': {
    updatedAt: springBootAiKo.frontmatter.updatedAt,
    editions: {ko: springBootAiKo, en: springBootAiEn},
  },
  '6ad4fb7dea8c6f87': {
    updatedAt: costCenterBudgetsKo.frontmatter.updatedAt,
    editions: {ko: costCenterBudgetsKo, en: costCenterBudgetsEn},
  },
  '097c455a9b953f24': {
    updatedAt: codeqlModelsKo.frontmatter.updatedAt,
    editions: {ko: codeqlModelsKo, en: codeqlModelsEn},
  },
  '0915f64eb6629c85': {
    updatedAt: copilotRetirementKo.frontmatter.updatedAt,
    editions: {ko: copilotRetirementKo, en: copilotRetirementEn},
  },
  '52ee7abbb037f678': {
    updatedAt: azureAutofixKo.frontmatter.updatedAt,
    editions: {ko: azureAutofixKo, en: azureAutofixEn},
  },
  '27d181b6a4903b28': {
    updatedAt: aiScanKo.frontmatter.updatedAt,
    editions: {ko: aiScanKo, en: aiScanEn},
  },
  '50b97c32c1d2c027': {
    updatedAt: buildkiteSecretsKo.frontmatter.updatedAt,
    editions: {ko: buildkiteSecretsKo, en: buildkiteSecretsEn},
    sources: [
      'https://buildkite.com/resources/changelog/414-manage-secrets-from-pipeline-settings/',
      'https://github.com/buildkite/buildkite-mcp-server/releases/tag/v1.23.0',
    ],
  },
  '59c87ea544e0e5db': {
    updatedAt: cloudflareWafKo.frontmatter.updatedAt,
    editions: {ko: cloudflareWafKo, en: cloudflareWafEn},
  },
  'bb5be26c24786b21': {
    updatedAt: cncfKusariKo.frontmatter.updatedAt,
    editions: {ko: cncfKusariKo, en: cncfKusariEn},
  },
  'fecc68bc1f0f9da3': {
    updatedAt: kubernetesAdmissionKo.frontmatter.updatedAt,
    editions: {ko: kubernetesAdmissionKo, en: kubernetesAdmissionEn},
  },
  '973739bcb859e5ab': {
    updatedAt: copilotCloudMultipliersKo.frontmatter.updatedAt,
    editions: {ko: copilotCloudMultipliersKo, en: copilotCloudMultipliersEn},
  },
  'c2532ba4f69bf1ba': {
    updatedAt: microsoftMdashKo.frontmatter.updatedAt,
    editions: {ko: microsoftMdashKo, en: microsoftMdashEn},
  },
  '5fe80662057aa753': {
    updatedAt: advancedSecurityBudgetKo.frontmatter.updatedAt,
    editions: {ko: advancedSecurityBudgetKo, en: advancedSecurityBudgetEn},
  },
  '9aee971925826c50': {
    updatedAt: starletteBadHostKo.frontmatter.updatedAt,
    editions: {ko: starletteBadHostKo, en: starletteBadHostEn},
  },
  'c505a5c997b12684': {
    updatedAt: trackingSchemaDeliveryKo.frontmatter.updatedAt,
    editions: {ko: trackingSchemaDeliveryKo, en: trackingSchemaDeliveryEn},
  },
  '72477d086944244f': {
    updatedAt: netscalerOriginControlsKo.frontmatter.updatedAt,
    editions: {ko: netscalerOriginControlsKo, en: netscalerOriginControlsEn},
  },
  'c78cf468160e1a45': {
    updatedAt: emudhraTrustReviewKo.frontmatter.updatedAt,
    editions: {ko: emudhraTrustReviewKo, en: emudhraTrustReviewEn},
  },
  'd9492522fb4514ef': {
    updatedAt: claudeBenchmarkKo.frontmatter.updatedAt,
    editions: {ko: claudeBenchmarkKo, en: claudeBenchmarkEn},
  },
  '3e483be55bb45ecb': {
    updatedAt: gptRetirementCorrectionsKo.frontmatter.updatedAt,
    editions: {ko: gptRetirementCorrectionsKo, en: gptRetirementCorrectionsEn},
  },
  'be1017688a0667ca': {
    updatedAt: gpt41RetirementKo.frontmatter.updatedAt,
    editions: {ko: gpt41RetirementKo, en: gpt41RetirementEn},
  },
  '9efda109fcdd4210': {
    updatedAt: sonnet4RetirementKo.frontmatter.updatedAt,
    editions: {ko: sonnet4RetirementKo, en: sonnet4RetirementEn},
  },
  '09e0d0ec5ed64f8a': {
    updatedAt: grokRetirementConfirmationKo.frontmatter.updatedAt,
    editions: {ko: grokRetirementConfirmationKo, en: grokRetirementConfirmationEn},
  },
  '28ede0247b95214f': {
    updatedAt: codeReviewExceptionKo.frontmatter.updatedAt,
    editions: {ko: codeReviewExceptionKo, en: codeReviewExceptionEn},
  },
  'c12b394bcd713139': {
    updatedAt: dependabotRetentionKo.frontmatter.updatedAt,
    editions: {ko: dependabotRetentionKo, en: dependabotRetentionEn},
  },
  'd92a8a6927fa76ff': {
    updatedAt: geminiRetirementKo.frontmatter.updatedAt,
    editions: {ko: geminiRetirementKo, en: geminiRetirementEn},
  },
  '46983b9e8a1cf49c': {
    updatedAt: copyFailKo.frontmatter.updatedAt,
    editions: {ko: copyFailKo, en: copyFailEn},
  },
  'ecc191be72688d94': {
    updatedAt: metisKo.frontmatter.updatedAt,
    editions: {ko: metisKo, en: metisEn},
  },
  '92303a0e5010240e': {
    updatedAt: athenaKo.frontmatter.updatedAt,
    editions: {ko: athenaKo, en: athenaEn},
  },
  '4380abffaf1a31e0': {
    updatedAt: gitlabKo.frontmatter.updatedAt,
    editions: {ko: gitlabKo, en: gitlabEn},
  },
  '0a337adda878feca': {
    updatedAt: copilotCreditsKo.frontmatter.updatedAt,
    editions: {ko: copilotCreditsKo, en: copilotCreditsEn},
  },
  'd123262315e62321': {
    updatedAt: npmPolicyKo.frontmatter.updatedAt,
    editions: {ko: npmPolicyKo, en: npmPolicyEn},
  },
  '7c3a8ce4dcd53d2b': {
    updatedAt: regionalFailoverKo.frontmatter.updatedAt,
    editions: {ko: regionalFailoverKo, en: regionalFailoverEn},
  },
  '68e2ee5d21f7dc1b': {
    updatedAt: inferenceCostKo.frontmatter.updatedAt,
    editions: {ko: inferenceCostKo, en: inferenceCostEn},
  },
  '4a59615041b968ae': {
    updatedAt: phpWafKo.frontmatter.updatedAt,
    editions: {ko: phpWafKo, en: phpWafEn},
  },
  'f05ff63990b375e2': {
    updatedAt: springBootNetworkKo.frontmatter.updatedAt,
    editions: {ko: springBootNetworkKo, en: springBootNetworkEn},
  },
  '942a88912e2e412f': {
    updatedAt: timeSeriesIdentityKo.frontmatter.updatedAt,
    editions: {ko: timeSeriesIdentityKo, en: timeSeriesIdentityEn},
  },
  '38bfcb4310c98b8d': {
    updatedAt: workersProfilingKo.frontmatter.updatedAt,
    editions: {ko: workersProfilingKo, en: workersProfilingEn},
  },
  'ad44e1abd30ad1f2': {
    updatedAt: springSecurityReleasesKo.frontmatter.updatedAt,
    editions: {ko: springSecurityReleasesKo, en: springSecurityReleasesEn},
  },
  '2b6f4abe346a373d': {
    updatedAt: springSecurityTriageKo.frontmatter.updatedAt,
    editions: {ko: springSecurityTriageKo, en: springSecurityTriageEn},
  },
  '81aa0c8f7db4aee1': {
    updatedAt: awsFinOpsScopeKo.frontmatter.updatedAt,
    editions: {ko: awsFinOpsScopeKo, en: awsFinOpsScopeEn},
  },
  'eea31f00e6ce7be1': {
    updatedAt: aiSecurityIdentityKo.frontmatter.updatedAt,
    editions: {ko: aiSecurityIdentityKo, en: aiSecurityIdentityEn},
  },
  'e858b2ec6331d84e': {
    updatedAt: cloudflareMcpIdentityKo.frontmatter.updatedAt,
    editions: {ko: cloudflareMcpIdentityKo, en: cloudflareMcpIdentityEn},
  },
  '3f90329447f77e33': {
    updatedAt: thirdPartyAgentValidationKo.frontmatter.updatedAt,
    editions: {ko: thirdPartyAgentValidationKo, en: thirdPartyAgentValidationEn},
  },
  'db11f89181439d98': {
    updatedAt: securityInsightsBatchingKo.frontmatter.updatedAt,
    editions: {ko: securityInsightsBatchingKo, en: securityInsightsBatchingEn},
  },
  'ce26c7555a2bf537': {
    updatedAt: windowsAgentContainmentKo.frontmatter.updatedAt,
    editions: {ko: windowsAgentContainmentKo, en: windowsAgentContainmentEn},
  },
  '7067e48d153e8525': {
    updatedAt: argoCdRcSecurityKo.frontmatter.updatedAt,
    editions: {ko: argoCdRcSecurityKo, en: argoCdRcSecurityEn},
  },
  'e467e85426c883ef': {
    updatedAt: aiSecurityCourseScopeKo.frontmatter.updatedAt,
    editions: {ko: aiSecurityCourseScopeKo, en: aiSecurityCourseScopeEn},
  },
  'd17b2ae1f047cf94': {
    updatedAt: cloudSecurityPodcastIsolationKo.frontmatter.updatedAt,
    editions: {ko: cloudSecurityPodcastIsolationKo, en: cloudSecurityPodcastIsolationEn},
  },
  'e458b053b5a9f878': {
    updatedAt: innersourceRemediationKo.frontmatter.updatedAt,
    editions: {ko: innersourceRemediationKo, en: innersourceRemediationEn},
  },
  '1e8ba1d86d179142': {
    updatedAt: copilotRiskAssessmentKo.frontmatter.updatedAt,
    editions: {ko: copilotRiskAssessmentKo, en: copilotRiskAssessmentEn},
  },
  '7ec61f556fb8d2c3': {
    updatedAt: cloudflareSecurityOverviewKo.frontmatter.updatedAt,
    editions: {ko: cloudflareSecurityOverviewKo, en: cloudflareSecurityOverviewEn},
  },
  '1c1c9e6c82aad3a4': {
    updatedAt: githubAdvisorySearchKo.frontmatter.updatedAt,
    editions: {ko: githubAdvisorySearchKo, en: githubAdvisorySearchEn},
  },
  '6944923e55b6bbd0': {
    updatedAt: teamcityOnPremisesAdvisoryKo.frontmatter.updatedAt,
    editions: {ko: teamcityOnPremisesAdvisoryKo, en: teamcityOnPremisesAdvisoryEn},
  },
  'c4a7f428da738696': {
    updatedAt: copilotCliSecurityReviewKo.frontmatter.updatedAt,
    editions: {ko: copilotCliSecurityReviewKo, en: copilotCliSecurityReviewEn},
  },
  'fe469724f5828fb0': {
    updatedAt: copilotAppSecurityReviewKo.frontmatter.updatedAt,
    editions: {ko: copilotAppSecurityReviewKo, en: copilotAppSecurityReviewEn},
  },
};
export type Entry = {
  title: string; language: Language; translationKey: string; slug: string; kind: 'post' | 'digest';
  publishedAt: Date; updatedAt?: Date; categories: string[]; tags: string[]; description: string; url: string;
  reviewStatus?: 'revised' | 'source-audited' | 'example';
  socialImage?: {src:string;alt:string;width:1200;height:630};
  legacyUrl?: string; legacySource?: string; post?: CollectionEntry<'posts'> | CollectionEntry<'technicalTranslations'>; digest?: CollectionEntry<'digests'>;
  renewal?: CollectionEntry<'renewals'>;
  translation?: CollectionEntry<'translations'>;
  supplement?: (typeof supplements)[string];
  renewalEdition?: CollectionEntry<'renewals'>['data']['editions']['en']; renewalFocus?:string;
};
const baseText = {
  en: { home: 'Home', posts: 'Writing', digest: 'Dev digest', categories: 'Categories', tags: 'Topics', search: 'Search', all: 'All writing', read: 'Read article', recent: 'Latest entries', empty: 'No entries in English yet.', archive: 'Explore the Korean archive', language: 'Language', about: 'Practical notes on Java, Spring, testing, and software engineering, with working examples and source references.', scope: 'AI summaries checked against source quotations and context. This is not a guarantee of factual accuracy.', source: 'Read source', published: 'Published', related: 'More to read', results: 'Search articles', searchHint: 'Search titles, topics, and article text', noResults: 'No matching articles.', footer: 'A developer’s working memory.', digestDescription: 'Development news and source links.', overview: 'Writing & development news', old: 'This entry is part of the original archive. The source descriptions may be in English.', notTranslated: 'This entry is not available in that language yet.' },
  ko: { home: '홈', posts: '개발 기록', digest: '개발 다이제스트', categories: '카테고리', tags: '주제', search: '검색', all: '전체 글', read: '글 읽기', recent: '최근 기록', empty: '아직 게시글이 없습니다.', archive: '한국어 아카이브 보기', language: '언어', about: 'Java와 소프트웨어, 개발하며 배운 것들을 기록합니다.', scope: 'AI 요약의 원문 인용과 문맥 일치를 확인했습니다. 사실의 진위를 보장하지 않습니다.', source: '원문 읽기', published: '발행일', related: '함께 읽을 글', results: '게시글 검색', searchHint: '제목, 주제, 본문으로 검색', noResults: '검색 결과가 없습니다.', footer: '개발하며 쌓아가는 기억.', digestDescription: '출처 링크와 함께 모아둔 개발 뉴스입니다.', overview: '개발 기록과 기술 뉴스', old: '기존 아카이브 글입니다. 수집 당시의 영문 설명이 포함될 수 있습니다.', notTranslated: '이 글은 해당 언어로 아직 번역되지 않았습니다.' },
};
export const text = {...baseText,...extraText};
let cache: Promise<Entry[]> | undefined;
export async function entries(includeExamples = false): Promise<Entry[]> {
  const all = await (cache ??= (async () => {
    const result: Entry[] = [];
    const digests = await getCollection('digests');
    const digestKeys = new Set(digests.map(d => `digest-${d.data.date}`));
    for (const post of await getCollection('posts')) {
      const d = post.data;
      if (d.publishedAt > new Date() || digestKeys.has(d.translationKey)) continue;
      const url = d.kind === 'digest' ? `/${d.language}/digest/${d.routeSlug}/` : `/${d.language}/posts/${d.routeSlug}/`;
      result.push({ ...d, slug: d.routeSlug, description: d.description || (d.kind === 'digest' ? ((post.body || '').match(/^- (?:한국어 AI 요약|출처 제공 설명|한줄 요약): (.+)$/m)?.[1]?.slice(0, 180) || text[d.language].digestDescription) : (post.body || '').replace(/```[\s\S]*?```/g, '').replace(/<[^>]*>|[#*`\[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180)), url, post });
    }
    for (const digest of digests) {
      const d = digest.data;
      if (d.publishedAt > new Date()) continue;
      for (const language of languages) {
        const note = d.editorNote?.[language];
        const supplement = supplements[`../content/article-supplements/digest-${d.date}-${language}.md`];
        result.push({ title: note?.title ?? (language === 'en' ? `Dev digest · ${d.date}` : `개발 다이제스트 · ${d.date}`), language, translationKey: `digest-${d.date}`, slug: d.date, kind: 'digest', publishedAt: d.publishedAt, updatedAt: supplement ? new Date(supplement.frontmatter.updatedAt) : d.updatedAt, supplement, categories: ['dev', 'digest'], tags: [...new Set(d.articles.flatMap(a => a.tags))], description: note?.description ?? d.articles[0].editions[language].summary, url: `/${language}/digest/${d.date}/`, digest });
      }
    }
    for (const renewal of await getCollection('renewals')) {
      const d=renewal.data;
      for (const language of languages) {
        const edition=d.editions[language];
        const release=renewalUpdates[d.id];
        const update=release?.editions[language]?.frontmatter;
        result.push({title:edition.title,language,translationKey:`renewal-${d.id}`,slug:d.slug,kind:'digest',
          publishedAt:new Date(d.editionPublishedAt[language]),updatedAt:new Date(update?.updatedAt ?? (update ? release.updatedAt : d.updatedAt)),
          categories:['dev','digest'],tags:d.tags,description:update?.description ?? edition.claims[0].text,
          url:`/${language}/digest/${d.slug}/`,renewal,renewalEdition:edition,renewalFocus:d.reviewFocus[language]});
      }
    }
    const available=await readdir('src/content/translations');
    const translations=available.some(name=>name.endsWith('.json')) ? await getCollection('translations') : [];
    const renewals=new Map((await getCollection('renewals')).map(r=>[r.data.id,r]));
    for(const translation of translations){
      const t=translation.data,renewal=renewals.get(t.renewalId);
      if(!renewal)throw new Error('Translation refers to an unknown approved renewal');
      validateTranslationSource(t,renewal.data,await readFile(`src/content/renewals/${t.renewalId}.json`,'utf8'));
      const edition=translatedEdition(t,renewal.data);
      const supplement=supplements[`../content/renewal-supplements/${renewal.data.slug}-${t.language}.md`];
      result.push({title:edition.title,language:t.language,translationKey:`renewal-${t.renewalId}`,slug:renewal.data.slug,kind:'digest',publishedAt:new Date(t.publishedAt),updatedAt:new Date(supplement?.frontmatter.updatedAt ?? t.updatedAt),supplement,categories:['dev','digest'],tags:renewal.data.tags,description:edition.claims[0].text,url:`/${t.language}/digest/${renewal.data.slug}/`,renewal,translation,renewalEdition:edition,renewalFocus:t.reviewFocus});
    }
    const technical = await checkTechnicalPublications();
    if(technical.approvedEditions){
      const approved=new Map(technical.records.map(record=>[record.path,record]));
      for(const post of await getCollection('technicalTranslations')){
        const d=post.data;
        const record=approved.get(`src/content/technical-translations/${d.language}/${d.translationKey}.md`);
        // Astro's Markdown entry loader trims only the outer document whitespace.
        if(!record || post.body!==record.body.trim())throw new Error('Technical collection differs from validated publication');
        const supplement=supplements[`../content/article-supplements/${d.routeSlug}-${d.language}.md`];
        result.push({title:d.title,language:d.language,translationKey:d.translationKey,slug:d.routeSlug,kind:'post',
          publishedAt:new Date(d.publishedAt),updatedAt:new Date(supplement?.frontmatter.updatedAt ?? d.updatedAt),supplement,categories:d.categories,tags:d.tags,
          description:d.description,url:`/${d.language}/posts/${d.routeSlug}/`,post});
      }
    }
    const urls = new Set<string>();
    const translationKeys = new Set<string>();
    for (const entry of result) {
      const key = `${entry.language}:${entry.translationKey}`;
      if (urls.has(entry.url) || translationKeys.has(key)) throw new Error(`Duplicate content route or translation: ${entry.url}`);
      urls.add(entry.url); translationKeys.add(key);
    }
    return result.sort((a,b) => b.publishedAt.getTime() - a.publishedAt.getTime());
  })());
  return includeExamples ? all : all.filter(entry => entry.reviewStatus !== 'example');
}
const dateFormats = new Map<Language, Intl.DateTimeFormat>();
export function formatDate(date: Date, lang: Language) {
  let formatter = dateFormats.get(lang);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(localeInfo[lang].dateLocale, { dateStyle: 'medium', timeZone: 'Asia/Seoul' });
    dateFormats.set(lang, formatter);
  }
  return formatter.format(date);
}
export function taxonomySlug(value: string) {
  const readable = value.normalize('NFKC').toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'topic';
  // Retain distinct tags such as SpringBoot/springboot and C++/C#.
  return readable === value ? readable : `${readable}-${createHash('sha256').update(value).digest('hex').slice(0, 10)}`;
}
export function taxonomyUrl(lang: Language, kind: 'tags' | 'categories', value: string) {
  return `/${lang}/${kind}/${encodeURIComponent(taxonomySlug(value))}/`;
}
export function alternateLinks(entry: Entry, all: Entry[]) {
  return all.filter(e => e.translationKey === entry.translationKey).map(e => ({ language: e.language, url: e.url }));
}

export async function publishedLanguages():Promise<Language[]>{
  const available=new Set((await entries()).map(e=>e.language));
  return [...nativeLanguages,...translationLanguages.filter(lang=>available.has(lang))];
}
