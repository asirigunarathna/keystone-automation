// Generated from OpenAPI by Keystone (npm run api:client); do not edit — regenerate instead (AUT-006).
// Source: http://localhost:9966/petclinic/v3/api-docs · tag: owners
import { z, type ApiClient, type RequestOptions } from '@framework';

export const PetTypeSchema = z.object({ name: z.string().min(1).max(80), id: z.number().int().min(0) });
export type PetType = z.infer<typeof PetTypeSchema>;

export const VisitSchema = z.object({
  date: z.iso.date().optional(),
  description: z.string().min(1).max(255),
  id: z.number().int().min(0),
  petId: z.number().int().min(0),
});
export type Visit = z.infer<typeof VisitSchema>;

export const PetSchema = z.object({
  name: z.string().min(0).max(30),
  birthDate: z.iso.date(),
  type: PetTypeSchema,
  id: z.number().int().min(0),
  ownerId: z.number().int().min(0).optional(),
  visits: z.array(VisitSchema),
});
export type Pet = z.infer<typeof PetSchema>;

export const OwnerSchema = z.object({
  firstName: z.string().min(1).max(30).regex(new RegExp("^[\\p{L}]+([ '-][\\p{L}]+){0,2}$", 'u')),
  lastName: z.string().min(1).max(30).regex(new RegExp("^[\\p{L}]+([ '-][\\p{L}]+){0,2}\\.?$", 'u')),
  address: z.string().min(1).max(255),
  city: z.string().min(1).max(80),
  telephone: z.string().min(1).max(20).regex(new RegExp('^[0-9]*$', 'u')),
  id: z.number().int().min(0).optional(),
  pets: z.array(PetSchema),
});
export type Owner = z.infer<typeof OwnerSchema>;

export const OwnerFieldsSchema = z.object({
  firstName: z.string().min(1).max(30).regex(new RegExp("^[\\p{L}]+([ '-][\\p{L}]+){0,2}$", 'u')),
  lastName: z.string().min(1).max(30).regex(new RegExp("^[\\p{L}]+([ '-][\\p{L}]+){0,2}\\.?$", 'u')),
  address: z.string().min(1).max(255),
  city: z.string().min(1).max(80),
  telephone: z.string().min(1).max(20).regex(new RegExp('^[0-9]*$', 'u')),
});
export type OwnerFields = z.infer<typeof OwnerFieldsSchema>;

export const OwnerPageSchema = z.object({
  content: z.array(OwnerSchema),
  page: z.number().int().min(0),
  size: z.number().int().min(1),
  totalElements: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type OwnerPage = z.infer<typeof OwnerPageSchema>;

export const PetFieldsSchema = z.object({
  name: z.string().min(0).max(30),
  birthDate: z.iso.date(),
  type: PetTypeSchema,
});
export type PetFields = z.infer<typeof PetFieldsSchema>;

export const PetPageSchema = z.object({
  content: z.array(PetSchema),
  page: z.number().int().min(0),
  size: z.number().int().min(1),
  totalElements: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PetPage = z.infer<typeof PetPageSchema>;

export const PetTypeFieldsSchema = z.object({ name: z.string().min(1).max(80) });
export type PetTypeFields = z.infer<typeof PetTypeFieldsSchema>;

export const ValidationMessageSchema = z.object({
  message: z.string(),
  additionalProperties: z.object({}).optional(),
});
export type ValidationMessage = z.infer<typeof ValidationMessageSchema>;

export const ProblemDetailSchema = z.object({
  type: z.url(),
  title: z.string(),
  status: z.number().int().min(400).max(600),
  detail: z.string(),
  timestamp: z.iso.datetime({ offset: true }),
  schemaValidationErrors: z.array(ValidationMessageSchema),
});
export type ProblemDetail = z.infer<typeof ProblemDetailSchema>;

export const RoleSchema = z.object({ name: z.string().min(1).max(80) });
export type Role = z.infer<typeof RoleSchema>;

export const SpecialtySchema = z.object({ id: z.number().int().min(0), name: z.string().min(1).max(80) });
export type Specialty = z.infer<typeof SpecialtySchema>;

export const UserSchema = z.object({
  username: z.string().min(1).max(80),
  password: z.string().min(1).max(80).optional(),
  enabled: z.boolean().optional(),
  roles: z.array(RoleSchema).optional(),
});
export type User = z.infer<typeof UserSchema>;

export const VetSchema = z.object({
  firstName: z.string().min(1).max(30).regex(new RegExp("^[\\p{L}]+([ '-][\\p{L}]+){0,2}$", 'u')),
  lastName: z.string().min(1).max(30).regex(new RegExp("^[\\p{L}]+([ '-][\\p{L}]+){0,2}\\.?$", 'u')),
  specialties: z.array(SpecialtySchema),
  id: z.number().int().min(0),
});
export type Vet = z.infer<typeof VetSchema>;

export const VisitFieldsSchema = z.object({
  date: z.iso.date().optional(),
  description: z.string().min(1).max(255),
});
export type VisitFields = z.infer<typeof VisitFieldsSchema>;

/** Typed calls for owners: one per operation, validating 2xx bodies against the spec. */
export const ownersApi = (api: ApiClient) => ({
  /** Get a pet owner by ID (@op:getOwner) */
  getOwner: (ownerId: string | number, options: RequestOptions = {}) =>
    api.get(`owners/${ownerId}`, { schema: OwnerSchema, expectStatus: 200, ...options }),
  /** Update a pet owner's details (@op:updateOwner) */
  updateOwner: (ownerId: string | number, options: RequestOptions = {}) =>
    api.put(`owners/${ownerId}`, { schema: OwnerSchema, expectStatus: 200, ...options }),
  /** Delete an owner by ID (@op:deleteOwner) */
  deleteOwner: (ownerId: string | number, options: RequestOptions = {}) =>
    api.delete(`owners/${ownerId}`, { schema: OwnerSchema, expectStatus: 200, ...options }),
  /** Get a pet by ID (@op:getOwnersPet) */
  getOwnersPet: (ownerId: string | number, petId: string | number, options: RequestOptions = {}) =>
    api.get(`owners/${ownerId}/pets/${petId}`, { schema: PetSchema, expectStatus: 200, ...options }),
  /** Update a pet's details (@op:updateOwnersPet) */
  updateOwnersPet: (ownerId: string | number, petId: string | number, options: RequestOptions = {}) =>
    api.put(`owners/${ownerId}/pets/${petId}`, { expectStatus: 204, ...options }),
  /** Lists pet owners (@op:listOwners) */
  listOwners: (options: RequestOptions = {}) =>
    api.get(`owners`, { schema: z.array(OwnerSchema), expectStatus: 200, ...options }),
  /** Adds a pet owner (@op:addOwner) */
  addOwner: (options: RequestOptions = {}) =>
    api.post(`owners`, { schema: OwnerSchema, expectStatus: 201, ...options }),
  /** Adds a pet to an owner (@op:addPetToOwner) */
  addPetToOwner: (ownerId: string | number, options: RequestOptions = {}) =>
    api.post(`owners/${ownerId}/pets`, { schema: PetSchema, expectStatus: 201, ...options }),
  /** Adds a vet visit (@op:addVisitToOwner) */
  addVisitToOwner: (ownerId: string | number, petId: string | number, options: RequestOptions = {}) =>
    api.post(`owners/${ownerId}/pets/${petId}/visits`, {
      schema: VisitSchema,
      expectStatus: 201,
      ...options,
    }),
});
