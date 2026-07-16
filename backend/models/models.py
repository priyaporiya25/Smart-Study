# MongoDB Models for Smart Study Assistant

# User Schema
"""
{
    "_id": ObjectId,
    "name": String,
    "email": String,
    "created_at": DateTime
}
"""

# Note Schema
"""
{
    "_id": ObjectId,
    "user_id": ObjectId,
    "title": String,
    "content": String,
    "subject": String,
    "created_at": DateTime,
    "updated_at": DateTime
}
"""

# Quiz Schema
"""
{
    "_id": ObjectId,
    "user_id": ObjectId,
    "title": String,
    "questions": [
        {
            "question": String,
            "options": [String],
            "answer": String
        }
    ],
    "created_at": DateTime
}
"""
