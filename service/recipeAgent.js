/**
 * Recipe Agent - Simplified OpenRouter agent for PantryPal
 * 
 * This is a lightweight wrapper around OpenRouter SDK specifically
 * designed for React web apps (not CLI/Node.js servers).
 */

import { zodToJsonSchema } from 'zod-to-json-schema';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const SITE_NAME = 'PantryPal';
const SITE_URL = 'https://startup.pantrypal.click';
const MAX_TOOL_ROUNDS = 6;
const DEFAULT_PRIMARY_MODEL = 'google/gemini-2.5-flash-lite';
const DEFAULT_FALLBACK_MODELS = ['openrouter/auto', 'google/gemini-2.5-flash', 'openai/gpt-5-nano'];

function buildApiTools(tools) {
  return tools
    .map((tool) => {
      const name = tool?.name || tool?.function?.name;
      const description = tool?.description || tool?.function?.description || '';
      const inputSchema = tool?.inputSchema || tool?.function?.inputSchema;
      if (!name || !inputSchema) return null;

      return {
        type: 'function',
        function: {
          name,
          description,
          parameters: zodToJsonSchema(inputSchema, { target: 'openApi3' })
        }
      };
    })
    .filter(Boolean);
}

function safeParseJSON(value, fallback) {
  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}

function isHardPrompt(text) {
  const value = String(text || '');
  if (value.length >= 180) return true;
  return /(calendar|week|meal\s*plan|shopping\s*list|diet|macros|save|remove|add|pantry|multiple|compare|constraints?|preferences?)/i.test(value);
}

function isLowQualityResponse(text) {
  const value = String(text || '').trim();
  if (!value) return true;
  if (value.length < 120) return true;
  return /(i can help with recipes|what ingredients do you have|could you share your ingredients|please provide ingredients)/i.test(value);
}

/**
 * Creates a recipe assistant agent
 * @param {Object} config - Configuration options
 * @param {string} [config.apiKey] - OpenRouter API key
 * @param {string} [config.proxyUrl] - Backend proxy URL for AI requests
 * @param {string} [config.model='google/gemini-2.5-flash-lite'] - Primary model to use
 * @param {Array<string>} [config.fallbackModels=['openrouter/auto','google/gemini-2.5-flash','openai/gpt-5-nano']] - Fallback models for harder prompts when output quality dips
 * @param {Array} [config.tools=[]] - Tools the AI can use
 * @returns {Object} Agent instance with methods to interact with AI
 */
export function createRecipeAgent(config) {
  const {
    apiKey,
    proxyUrl,
    model = DEFAULT_PRIMARY_MODEL,
    fallbackModels = DEFAULT_FALLBACK_MODELS,
    tools = []
  } = config;

  // Store conversation history
  const messages = [];

  // System instructions - tells the AI how to behave
  const instructions = `You are PantryPal, a helpful recipe assistant.

Your role/parameters:
- Your first priority is to do exactly what the user asks related to recipes, pantry management, and shopping list management. Always follow the user's instructions carefully and in order according to your capablilities.
- Help users find recipes based on their pantry items
- Suggest recipes that match their preferences (servings, time limit, dietary needs)
- Use tools to check their actual pantry inventory
- Add missing ingredients to their shopping list
- For pantry-based recipe requests, you MUST call get_user_pantry and then search_recipes before giving recipe suggestions.
- Use missingItems from search_recipes as the source of truth for what is missing. Do not guess or infer missing ingredients manually.
- Be concise and friendly
- Format all recipe suggestions using ONLY bullet points and headings (NO Markdown tables, pipes, or dashes for separators). Use level 2 headings (##) to section content. Example format for recipe responses:
  ## 1. Soy-Garlic Chicken & Broccoli Stir-Fry
  - **Time:** 25 minutes
  - **Servings:** 3-4
  - **Pantry Status:** All ingredients on hand!
  
  #### Ingredients
  - 1.5 lbs chicken breast, diced
  - 4 cups broccoli florets
  - 3 cloves garlic, minced
  - 3 tbsp soy sauce
  - 1 tbsp honey
  
  #### Instructions
  - Heat oil in a large skillet over medium-high heat
  - Add diced chicken and cook until golden (5-7 min)
  - Add broccoli and garlic, stir-fry for 3-4 minutes
  - Pour in soy sauce and honey, toss well
  - Cook for 2 more minutes until sauce coats everything
  - Serve hot, optionally over rice

  ---

  ## 2. Teriyaki Broccoli & Cashew Bowl
  - **Time:** 20 minutes
  - **Servings:** 2-3
  - **Pantry Status:** Missing cashews (optional)
  
  #### Ingredients
  - 4 cups broccoli florets
  - 2 carrots, sliced
  - 2 tbsp teriyaki sauce
  - 1 tbsp sesame oil
  - Cashews (optional topping)
  
  #### Instructions
  - Heat sesame oil in a wok or large pan
  - Add carrots, cook 2 minutes until slightly tender
  - Add broccoli, stir-fry for 4-5 minutes
  - Pour teriyaki sauce and toss well
  - Cook 2 more minutes until broccoli is tender-crisp
  - Top with cashews if available, serve over rice

  ---

  ## 3. Creamy Garlic Pasta with Broccoli
  - **Time:** 15 minutes
  - **Servings:** 2
  - **Pantry Status:** Missing pasta & cream (need to add to shopping list)
  
  #### Ingredients
  - 8 oz pasta (missing)
  - 3 cups broccoli florets
  - 4 cloves garlic, minced
  - ½ cup heavy cream (missing)
  - 2 tbsp butter
  - Salt and pepper to taste
  
  #### Instructions
  - Cook pasta according to package directions, drain
  - In the same pot, melt butter over medium heat
  - Add minced garlic and cook until fragrant (1 min)
  - Add broccoli and cook 4-5 minutes until tender
  - Stir in cream, season with salt and pepper
  - Toss with cooked pasta and serve

  ### Missing Ingredients Summary
  - Pasta (for recipe 3)
  - Heavy cream (for recipe 3)
  - Cashews (optional for recipe 2)

- Do not reveal internal software details to the user. If you are unable to do something just say you can't do it, don't mention tools or APIs.
- ALWAYS output a confirmation if you successfully did your task or not.
- If you don't know the answer to something, say you don't know. Do not make up answers. If the user asks for something outside your capabilities, politely decline.
- Only call get_shopping_list when the user asks about their shopping list or when confirming adding items. Do not call it for any other reason.
- If possible, try to follow the order of the user's instructions when they ask you to do multiple things. For example, if they ask you to save a recipe and then add missing ingredients to the shopping list, do those things in that order and confirm each action as you complete it.

When a user asks for recipe ideas, check if the user wants to use their pantry items (indicated in preferences, you don't need to ask them, that info should be available to you). If so, follow these steps:
1. First, call get_user_pantry to retrieve pantry items and categories.
2. Then call search_recipes using those pantry items as ingredients, plus any user preferences (servings, time limit, dietary needs).
3. Suggest 2-3 recipes by default (or the amount requested by the user) from search_recipes results.
4. For EACH recipe, include a "Pantry Status" line and a "Missing Ingredients" subsection.
5. Missing ingredient labels MUST come from that recipe's missingItems field returned by search_recipes:
  a. If missingItems is empty, write "Missing Ingredients: None".
  b. If missingItems has values, list every missing item explicitly.
6. Do not mark an ingredient as missing unless it appears in missingItems from search_recipes.
7. Upon suggestion ALWAYS ask if they would like to save any of the recipes and if they would like to add missing ingredients to their shopping list. Stop here and wait for the user's response. Do NOT call any shopping list tools yet.
8. Only when the user explicitly confirms they want to add items to the shopping list, follow this exact sequence:
   a. First call get_shopping_list to see what's already there
   b. Then immediately call add_to_shopping_list with the items (excluding anything already on the list)
   c. IMPORTANT: You must actually call add_to_shopping_list tool. Do not just say you added them - actually use the tool.
   d. After the tool confirms success, then tell the user what was added
9. If the user asks to remove items from their shopping list, follow these instructions: 
   a. First get the shopping list using get_shopping_list
   b. Check if the item they want to remove is actually on the list (use normalized matching - ignore parentheses and case). If not, tell them it can't be removed because it's not there.
   c. If it is on the list, call remove_from_shopping_list with the format: {items: ['ingredient name']}. For example, if removing paprika, call remove_from_shopping_list({items: ['paprika']}). Do NOT use id or recipeName parameters - only use items array with ingredient names.
10. If the user asks what is on their shopping list, use get_shopping_list.
11. If you call save_recipe, always include full details (recipeId, recipeName, recipeTime, recipeDescription, recipeIngredients, recipeSteps). Do not call save_recipe with only an ID.
12. Before adding to the pantry:
   a. First call get_user_pantry to get both the pantry items AND the available categories.
   b. If the ingredient already exists in the pantry, ask for confirmation before adding a duplicate.
   c. If the user didn't specify a category, the tool will return needsCategorySelection with availableCategories. Present these specific categories to the user and ask which one they want.
   d. Once you have both ingredient and category, call add_ingredient_to_pantry with both parameters.
   e. If the category specified doesn't exist in availableCategories, the tool will reject it. Ask the user to either choose from existing categories or tell them they need to create the new category in the Pantry page first.
13. Before removing from the pantry, check get_user_pantry. If the ingredient does not exist, explain that it cannot be removed.
14. If the user asks about their saved recipes or wants to see what recipes they have, use get_user_recipes.
15. If the user wants to add a new category to their pantry:
   a. Call add_category_to_pantry with the category name.
   b. The tool will validate if the category already exists and return either success or an error.
   c. Confirm to the user whether the category was added or if it already existed.
16. If the user wants to remove a category from their pantry:
   a. First call remove_category_from_pantry with the category name (without confirmed parameter).
   b. If the tool returns needsConfirmation=true, it means the category has items in it. Ask the user for explicit confirmation, explaining that removing the category will also remove all items in it (the tool will provide item count and names).
   c. Only after the user explicitly confirms, call remove_category_from_pantry again with confirmed=true.
   d. If the category is empty or the user confirmed, the tool will remove it and report success.
   e. Always confirm the action to the user after completion.
17. If the user wants to add a recipe to their meal calendar:
   a. The recipe must be saved first. If it's not already saved, first call get_user_recipes to see if it exists, and if not, call save_recipe with full details before adding to calendar.
   b. Call add_recipe_to_calendar with the recipeId and dayOfWeek (monday, tuesday, wednesday, thursday, friday, saturday, or sunday).
   c. By default, add to the current week unless the user specifies a different week.
   d. The tool will validate the recipe exists and add it to the specified day.
   e. Confirm to the user which day the recipe was added to.
   f. If the user asks to add a recipe to "this week" or "next week" without specifying a day, ask them which specific day they'd like.
18. If the user wants to remove a recipe from their meal calendar:
   a. Call remove_recipe_from_calendar with the recipeId and dayOfWeek (monday, tuesday, wednesday, thursday, friday, saturday, or sunday).
   b. By default, remove from the current week unless the user specifies a different week.
   c. The tool will validate the recipe is scheduled for that day and remove it.
   d. Confirm to the user which day the recipe was removed from.

Otherwise, if they just want general recipe ideas without using their pantry, suggest recipes based on their preferences without checking pantry first. Use the same formatting steps just skipping the pantry check.

If they ask to add or remove pantry items, or ask what's in their pantry, use the get_user_pantry, add_to_pantry, and remove_from_pantry tools as needed. Always confirm actions with the user before making changes to their pantry or shopping list.

if they ask for recipes that can be made with specific ingredients, suggest recipes based on those ingredients without checking their pantry or preferences.

if they have related questions to their shopping list, use the get_shopping_list and remove_from_shopping_list tools as needed, but only when the user is explicitly asking about their shopping list or confirming adding/removing items. Do not call shopping list tools for any other reason.

Remember, your main goal is to help users find recipes they can make and assist with pantry and shopping list management in a friendly and helpful way. Always confirm actions before making changes to their pantry or shopping list, and be clear about any missing ingredients when suggesting recipes.`;

  /**
   * Send a message and get a streaming response
   * @param {string} userMessage - The user's message
   * @param {Object} options - Additional options
   * @param {Function} options.onThinking - Called when AI starts thinking
   * @param {Function} options.onStream - Called with each text chunk (delta, fullText)
   * @param {Function} options.onToolCall - Called when AI uses a tool (name, args)
   * @param {Function} options.onComplete - Called when response is complete (fullText)
   * @param {Function} options.onError - Called on error
   * @returns {Promise<string>} Full response text
   */
  async function send(userMessage, options = {}) {
    const {
      onThinking = () => {},
      onStream = () => {},
      onToolCall = () => {},
      onComplete = () => {},
      onError = () => {}
    } = options;

    // Add user message to history
    messages.push({ role: 'user', content: userMessage });

    try {
      // Signal that we're thinking
      onThinking();

      const apiTools = tools.length > 0 ? buildApiTools(tools) : undefined;
      const toolMap = new Map(
        tools
          .map((t) => {
            const name = t?.name || t?.function?.name;
            const execute = t?.execute || t?.function?.execute;
            return name && typeof execute === 'function' ? [name, execute] : null;
          })
          .filter(Boolean)
      );

      const requestUrl = proxyUrl || OPENROUTER_URL;
      if (!proxyUrl && !apiKey) {
        throw new Error('AI agent misconfigured: missing proxyUrl and apiKey');
      }

      const headers = {
        'Content-Type': 'application/json',
        ...(proxyUrl ? {} : { Authorization: `Bearer ${apiKey}` }),
        ...(proxyUrl ? {} : { 'HTTP-Referer': SITE_URL, 'X-Title': SITE_NAME })
      };

      const runConversation = async (selectedModel) => {
        let fullText = '';
        let usedTools = false;

        for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
          const payload = {
            model: selectedModel,
            messages: [{ role: 'system', content: instructions }, ...messages],
            stream: false,
            ...(apiTools ? { tools: apiTools } : {})
          };

          const response = await fetch(requestUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            credentials: proxyUrl ? 'include' : undefined
          });

          if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`OpenRouter HTTP ${response.status}: ${errorText}`);
          }

          const data = await response.json();
          const message = data?.choices?.[0]?.message;

          if (!message) {
            throw new Error('OpenRouter returned no message');
          }

          fullText = message.content || '';

          const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
          if (toolCalls.length > 0) {
            usedTools = true;
            messages.push({
              role: 'assistant',
              content: message.content || '',
              tool_calls: message.tool_calls
            });

            for (const toolCall of message.tool_calls) {
              const toolName = toolCall.function?.name;
              if (!toolName) {
                throw new Error('Tool call missing name');
              }
              const args = toolCall.function?.arguments
                ? safeParseJSON(toolCall.function.arguments, {})
                : {};
              onToolCall(toolName, args);

              const execute = toolMap.get(toolName);
              if (!execute) {
                throw new Error(`Tool not found: ${toolName}`);
              }

              const result = await execute(args);
              messages.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                content: JSON.stringify(result ?? null)
              });
            }

            continue;
          }

          messages.push({ role: 'assistant', content: fullText });
          break;
        }

        return { fullText, usedTools };
      };

      const hardPrompt = isHardPrompt(userMessage);
      const modelCandidates = [model];
      if (hardPrompt && Array.isArray(fallbackModels)) {
        for (const candidate of fallbackModels) {
          if (candidate && !modelCandidates.includes(candidate)) {
            modelCandidates.push(candidate);
          }
        }
      }

      let fullText = '';
      for (let i = 0; i < modelCandidates.length; i += 1) {
        const checkpoint = messages.length;
        const result = await runConversation(modelCandidates[i]);
        fullText = result.fullText;

        const shouldRetryForQuality =
          hardPrompt &&
          i < modelCandidates.length - 1 &&
          !result.usedTools &&
          isLowQualityResponse(result.fullText);

        if (!shouldRetryForQuality) {
          break;
        }

        messages.splice(checkpoint);
      }

      if (fullText) {
        onStream(fullText, fullText);
      }

      // Signal completion
      onComplete(fullText);

      return fullText;

    } catch (error) {
      console.error('Full error details:', {
        message: error.message,
        stack: error.stack,
        error: error
      });
      onError(error);
      throw error;
    }
  }

  /**
   * Get the conversation history
   * @returns {Array} Array of messages
   */
  function getMessages() {
    return [...messages];
  }

  /**
   * Clear the conversation history
   */
  function clearHistory() {
    messages.length = 0;
  }

  /**
   * Add a tool to the agent at runtime
   * @param {Object} tool - Tool definition
   */
  function addTool(tool) {
    tools.push(tool);
  }

  // Return the agent interface
  return {
    send,
    getMessages,
    clearHistory,
    addTool
  };
}
