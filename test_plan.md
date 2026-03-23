# Goal Description
Create a testing automation strategy for the AI Tinder frontend application. This plan maps the swipe and interaction behaviors to concrete automated tests, strictly using the terminology defined in the testing lecture (SUT, input, output, comparator, and oracle).

## Proposed Changes
We have created a new test suite file matching this implementation plan.

### `app.test.js`
This conceptual file contains the automated test cases verifying the SUT's behavior against the defined oracles.

#### Case 1: Partition Testing for Right Swipe (Like)
*   **SUT (System Under Test):** The drag event handlers and state management in `app.js`.
*   **Input:** A sequence of mocked `mousedown`, `mousemove` (where the mock `currentX > 100`), and `mouseup` events applied to the active `.card` element.
*   **Output:** The state of the DOM and the `actionHistory` array after the animation delay.
*   **Comparator:** Exact match.
*   **Oracle:** The `actionHistory` array length increases by 1, the newly appended action string is strictly `"like"`, and the top `.card` element is successfully removed from the DOM.

#### Case 2: White-Box Testing for Photo Cycling 
*   **SUT:** The `cyclePhoto()` function and tap detection logic.
*   **Input:** Two synthetic click/tap events on the active card executing within the `DOUBLE_TAP_DELAY` (300ms) with minimal pixel movement.
*   **Output:** The `currentPhotoIndex` of the active profile and the `src` attribute of the updated `.card__media` image.
*   **Comparator:** Exact match.
*   **Oracle:** The `currentPhotoIndex` evaluates to EXACTLY `(previousIndex + 1) % images.length` and the `src` attribute of the image matches the expected photo URL index.

#### Case 3: Edge Case Testing for Empty Deck
*   **SUT:** The `renderDeck()` logic inside `app.js`.
*   **Input:** The `profiles` JavaScript array is explicitly set to empty `[]` and `renderDeck()` is executed.
*   **Output:** The subset of rendered HTML contained inside `deckEl`.
*   **Comparator:** Under-approximation (Sub-string match).
*   **Oracle:** The output DOM string must contain the exact value `<div class="deck__empty">` instead of throwing an undefined error.

#### Case 4: Controlling Flaky Tests (Network Calls)
*   **SUT:** The `dismissCard(action)` network request.
*   **Input:** A swipe action that triggers an API call (`fetch` POST to `/api/actions`).
*   **Output:** The outbound network request payload.
*   **Comparator:** Exact match on the JSON body content.
*   **Oracle:** A POST request is dispatched to the provided URL containing exactly `{ profileId: [ID], action: [TYPE] }`.
*   **Mitigation Strategy for Flakiness:** As warned in the lecture regarding "relying on the network", these tests must be stabilized. To prevent flaky tests caused by backend downtime or latency, we will **stub/mock** the `fetch` function so the SUT runs deterministically.
