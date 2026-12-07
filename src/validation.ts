import { z } from "zod";

type FieldErrors = Record<string, string>;

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,30}$/;
const MAX_HANDS = 5000;


function requiredText(errorMessage: string) {
  return z.string(errorMessage).trim().min(1, errorMessage);
}

const profileSchema = z.object({
  firstName: requiredText("first name required"),
  lastName: requiredText("last name required"),
  email: requiredText("email required").pipe(z.email("invalid email")),
  phone: z.string().trim().max(20, "max 20 characters").optional(),
});

const playerSchema = profileSchema.extend({
  githubHandle: requiredText("github username required"),
});

const organizerSchema = profileSchema.extend({
  organization: requiredText("organization required"),
});

const accountSchema = z.object({
  username: requiredText("username required").regex(
    USERNAME_PATTERN,
    "3 to 30 letters, numbers, _ or -",
  ),
  password: z.string("at least 6 characters").min(6, "at least 6 characters"),
  role: z.enum(["player", "organizer"], "role required"),
});

const HANDS_ERROR_MESSAGE = `whole number from 1 to ${MAX_HANDS}`;
const PRIZE_ERROR_MESSAGE = "must be 0 or more";

const tournamentSchema = z.object({
  name: requiredText("name required").max(80, "max 80 characters"),
  handsPerMatch: z.coerce
    .number(HANDS_ERROR_MESSAGE)
    .int(HANDS_ERROR_MESSAGE)
    .min(1, HANDS_ERROR_MESSAGE)
    .max(MAX_HANDS, HANDS_ERROR_MESSAGE)
    .optional(),
  prizePool: z.coerce.number(PRIZE_ERROR_MESSAGE).min(0, PRIZE_ERROR_MESSAGE).optional(),
});


// first error per field
function toFieldErrors(result: z.ZodSafeParseResult<unknown>): FieldErrors {
  const errors: FieldErrors = {};

  if (result.success) {
    return errors;
  }

  for (const issue of result.error.issues) {
    const field = String(issue.path[0]);

    if (!errors[field]) {
      errors[field] = issue.message;
    }
  }

  return errors;
}


function schemaForRole(role: unknown) {
  if (role === "player") {
    return playerSchema;
  }

  if (role === "organizer") {
    return organizerSchema;
  }

  return profileSchema;
}


function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}


function validateProfile(
  body: Record<string, unknown>,
  role: unknown,
  partial: boolean,
): FieldErrors {
  const schema = schemaForRole(role);

  if (partial) {
    return toFieldErrors(schema.partial().safeParse(body));
  }

  return toFieldErrors(schema.safeParse(body));
}


function validateRegistration(
  body: Record<string, unknown>,
): FieldErrors {
  const accountErrors = toFieldErrors(accountSchema.safeParse(body));
  const profileErrors = validateProfile(body, body.role, false);

  return { ...accountErrors, ...profileErrors };
}


function validateTournament(
  body: Record<string, unknown>,
  partial: boolean,
): FieldErrors {
  if (partial) {
    return toFieldErrors(tournamentSchema.partial().safeParse(body));
  }

  return toFieldErrors(tournamentSchema.safeParse(body));
}

export { validateProfile, validateRegistration, validateTournament, hasErrors };
