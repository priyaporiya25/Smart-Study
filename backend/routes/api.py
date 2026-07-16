# API Routes for Smart Study Assistant
# This file can be expanded with additional routes

from flask import Blueprint, jsonify, request

api = Blueprint('api', __name__, url_prefix='/api')

@api.route('/test', methods=['GET'])
def test_route():
    """Test route"""
    return jsonify({"message": "API route working"}), 200
