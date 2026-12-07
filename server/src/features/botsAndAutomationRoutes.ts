export {
  evaluateAutomationRules,
  isSafeAutomationRegex,
  doesRuleMatchConditions,
  type AutomationEvaluationInput,
  type AutomationEvaluationResult,
} from './automationRulesEngine.js';

export {
  sanitizeMessageComponents,
  hashBotToken,
  verifyBotAuthHeader,
  dispatchBotEvent,
  registerBotsAndAutomationRoutes,
  registerBotCommandSocketHandlers,
  type BotsAndAutomationDeps,
} from './botsAndAutomationHandlers.js';
