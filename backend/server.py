from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr
from typing import Optional, List, Dict, Any
import os
from datetime import datetime, timedelta
import uuid
import hashlib
import jwt
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ReturnDocument
import json
from bson import ObjectId

app = FastAPI(title="Secretary Agent API", version="1.0.0")
security = HTTPBearer()

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Database configuration
MONGO_URL = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
DB_NAME = os.environ.get('DB_NAME', 'secretary_agent_db')

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# JWT Configuration
JWT_SECRET = "your-secret-key-here"
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_DELTA = timedelta(days=7)

# Pydantic models
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    created_at: datetime

class ChatMessage(BaseModel):
    message: str
    context: Optional[Dict[str, Any]] = None

class ChatResponse(BaseModel):
    response: str
    action_required: Optional[str] = None
    options: Optional[List[str]] = None

class EmailConnection(BaseModel):
    provider: str = "gmail"
    
class CalendarConnection(BaseModel):
    provider: str = "google"

class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = None
    due_date: Optional[datetime] = None
    task_type: str  # 'email_alert', 'meeting_reminder', 'draft', etc.
    priority: str = "medium"

# Utility functions
def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def create_access_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.utcnow() + JWT_EXPIRATION_DELTA
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)) -> str:
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user_id
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

# Helper function to convert ObjectId to string
def serialize_doc(doc):
    if doc is None:
        return None
    if isinstance(doc, list):
        return [serialize_doc(item) for item in doc]
    if isinstance(doc, dict):
        result = {}
        for key, value in doc.items():
            if key == '_id':
                result['id'] = str(value)
            elif isinstance(value, ObjectId):
                result[key] = str(value)
            elif isinstance(value, dict) or isinstance(value, list):
                result[key] = serialize_doc(value)
            else:
                result[key] = value
        return result
    return doc

# Authentication endpoints
@app.post("/api/auth/register")
async def register(user_data: UserRegister):
    # Check if user already exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create new user
    user_id = str(uuid.uuid4())
    user_doc = {
        "_id": user_id,
        "email": user_data.email,
        "password": hash_password(user_data.password),
        "name": user_data.name,
        "created_at": datetime.utcnow(),
        "email_connected": False,
        "calendar_connected": False,
        "preferences": {
            "morning_briefing_time": "08:00",
            "emergency_keywords": ["urgent", "asap", "emergency"],
            "ai_model": "gpt-3.5-turbo"
        }
    }
    
    await db.users.insert_one(user_doc)
    
    # Generate access token
    access_token = create_access_token(user_id)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": serialize_doc(user_doc)
    }

@app.post("/api/auth/login")
async def login(user_data: UserLogin):
    # Find user
    user = await db.users.find_one({"email": user_data.email})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Verify password
    if hash_password(user_data.password) != user["password"]:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Generate access token
    access_token = create_access_token(str(user["_id"]))
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": serialize_doc(user)
    }

@app.get("/api/auth/me")
async def get_current_user(user_id: str = Depends(verify_token)):
    user = await db.users.find_one({"_id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    return serialize_doc(user)

# Jessica chat endpoints
@app.post("/api/chat/message")
async def chat_with_jessica(message: ChatMessage, user_id: str = Depends(verify_token)):
    user_message = message.message.lower()
    context = message.context or {}
    
    # Simple rule-based responses for MVP
    if any(word in user_message for word in ["draft", "email", "write"]):
        if "email_connected" not in context or not context["email_connected"]:
            return ChatResponse(
                response="I'd love to help you draft an email! First, let me connect to your email account so I can assist you better.",
                action_required="connect_email",
                options=["Connect Gmail", "Maybe later"]
            )
        else:
            return ChatResponse(
                response="Great! I can help you draft an email. What would you like to write about?",
                options=["Professional email", "Personal email", "Follow-up email", "Custom"]
            )
    
    elif any(word in user_message for word in ["remind", "meeting", "calendar", "appointment"]):
        if "calendar_connected" not in context or not context["calendar_connected"]:
            return ChatResponse(
                response="I can set up reminders and manage your calendar! Let me connect to your Google Calendar first.",
                action_required="connect_calendar",
                options=["Connect Google Calendar", "Maybe later"]
            )
        else:
            return ChatResponse(
                response="Perfect! I can help you with calendar management. What kind of reminder do you need?",
                options=["Meeting reminder", "Task reminder", "Custom reminder"]
            )
    
    elif any(word in user_message for word in ["alert", "notification", "notify"]):
        return ChatResponse(
            response="I can set up email alerts for you! I'll monitor your inbox and notify you about important emails from specific senders or with emergency keywords.",
            options=["Set up sender alerts", "Configure emergency alerts", "View current alerts"]
        )
    
    elif any(word in user_message for word in ["summary", "summarize", "briefing"]):
        return ChatResponse(
            response="I can provide email summaries and morning briefings! I'll analyze your emails and give you a concise overview of what's important.",
            options=["Daily email summary", "Morning briefing", "Custom summary"]
        )
    
    elif any(word in user_message for word in ["hello", "hi", "hey", "start"]):
        return ChatResponse(
            response="Hello! I'm Jessica, your personal secretary agent. I'm here to help you manage your emails, schedule, and stay organized. What would you like me to help you with today?",
            options=[
                "Draft an email",
                "Set up reminders", 
                "Configure alerts",
                "Get email summary",
                "Morning briefing"
            ]
        )
    
    else:
        return ChatResponse(
            response="I'm here to help you with email management, scheduling, and staying organized. Here's what I can do for you:",
            options=[
                "📧 Draft emails and replies",
                "⏰ Set meeting reminders",
                "🚨 Configure email alerts",
                "📋 Email summaries",
                "☀️ Morning briefings"
            ]
        )

# Connection endpoints
@app.post("/api/connections/email")
async def connect_email(connection: EmailConnection, user_id: str = Depends(verify_token)):
    # For MVP, just mark as connected
    await db.users.update_one(
        {"_id": user_id},
        {"$set": {"email_connected": True, "email_provider": connection.provider}}
    )
    
    return {"status": "success", "message": "Email connected successfully"}

@app.post("/api/connections/calendar")
async def connect_calendar(connection: CalendarConnection, user_id: str = Depends(verify_token)):
    # For MVP, just mark as connected
    await db.users.update_one(
        {"_id": user_id},
        {"$set": {"calendar_connected": True, "calendar_provider": connection.provider}}
    )
    
    return {"status": "success", "message": "Calendar connected successfully"}

# Task management endpoints
@app.post("/api/tasks")
async def create_task(task: TaskCreate, user_id: str = Depends(verify_token)):
    task_id = str(uuid.uuid4())
    task_doc = {
        "_id": task_id,
        "user_id": user_id,
        "title": task.title,
        "description": task.description,
        "due_date": task.due_date,
        "task_type": task.task_type,
        "priority": task.priority,
        "status": "pending",
        "created_at": datetime.utcnow(),
        "completed_at": None
    }
    
    await db.tasks.insert_one(task_doc)
    return serialize_doc(task_doc)

@app.get("/api/tasks")
async def get_tasks(user_id: str = Depends(verify_token)):
    tasks = await db.tasks.find({"user_id": user_id}).to_list(100)
    return [serialize_doc(task) for task in tasks]

@app.get("/api/dashboard/stats")
async def get_dashboard_stats(user_id: str = Depends(verify_token)):
    # Get user info
    user = await db.users.find_one({"_id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Get task counts
    total_tasks = await db.tasks.count_documents({"user_id": user_id})
    pending_tasks = await db.tasks.count_documents({"user_id": user_id, "status": "pending"})
    
    return {
        "user": serialize_doc(user),
        "connections": {
            "email_connected": user.get("email_connected", False),
            "calendar_connected": user.get("calendar_connected", False)
        },
        "tasks": {
            "total": total_tasks,
            "pending": pending_tasks,
            "completed": total_tasks - pending_tasks
        }
    }

# Health check
@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow()}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)