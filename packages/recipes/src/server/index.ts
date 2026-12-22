/** Server only: this entry pulls in the model SDK. Never import it from the app. */
export { createRecipeHandler, type HandlerDeps } from './handler';
export { suggestRecipes, NoRecipeError, type SuggestDeps } from './suggest';
export { planDay } from './plan';
export { claudeModel, type ClaudeOptions } from './model';
export { ModelOutputError, type RecipeModel } from './output';
