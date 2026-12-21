# API Documentation

Interactive Swagger UI is served at `http://localhost:4000/api/docs` (backed by [openapi.yaml](openapi.yaml)).
A ready-to-import Postman collection is available at [TripSphere.postman_collection.json](TripSphere.postman_collection.json).

## Response Envelope

Success:
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "requestId": "uuid",
    "timestamp": "2026-12-21T09:30:00.000Z",
    "pagination": { "page": 1, "limit": 12, "total": 10, "totalPages": 1, "hasNext": false, "hasPrev": false }
  }
}
```

Error:
```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "One or more input fields are invalid.", "details": [...] },
  "meta": { "requestId": "uuid", "timestamp": "2026-12-21T09:30:00.000Z" }
}
```
