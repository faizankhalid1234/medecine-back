# Backend Setup - MongoDB Required

## Option 1: Local MongoDB
1. Install: https://www.mongodb.com/try/download/community
2. Start MongoDB (Windows: run `mongod` or start MongoDB service)
3. `cd backend && npm run dev`

## Option 2: MongoDB Atlas (no install)
1. Go to https://cloud.mongodb.com → Create free cluster
2. Database Access → Add user
3. Network Access → Add IP Address → "Allow Access from Anywhere" (0.0.0.0/0)
4. Connect → Get connection string
5. Create `backend/.env`:
```
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxx.mongodb.net/medecine_db?retryWrites=true&w=majority
```
6. `cd backend && npm run dev`

## After backend runs:
- Seed data: POST http://localhost:5000/api/seed
- Or click "Load Medicines from FDA API" on the website
