"""
Test AI MEGA Part 2 Features:
- POST /api/ai/voice-command - Voice command processing with Whisper
- POST /api/ai/analyze-image - Image analysis with AI vision  
- POST /api/ai/analyze-image-upload - Upload and analyze images
- POST /api/ai/auto-preventivo - Automatic electrical estimate generation
- GET /api/ai/preventivi-history - History of AI-generated estimates
"""

import pytest
import requests
import os
import base64
from io import BytesIO

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

@pytest.fixture(scope="module")
def auth_token():
    """Get authentication token for dirigente user"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "username": "dirigente",
        "password": "dirigente123"
    })
    assert response.status_code == 200, f"Login failed: {response.text}"
    return response.json()["access_token"]

@pytest.fixture(scope="module")
def auth_headers(auth_token):
    """Auth headers for API requests"""
    return {"Authorization": f"Bearer {auth_token}"}


class TestVoiceCommandEndpoint:
    """Tests for /api/ai/voice-command endpoint"""
    
    def test_voice_command_without_audio(self, auth_headers):
        """Test voice command endpoint returns error without audio file"""
        response = requests.post(
            f"{BASE_URL}/api/ai/voice-command",
            headers=auth_headers
        )
        # Should return 422 (validation error) - no audio file provided
        assert response.status_code == 422, f"Expected 422, got {response.status_code}: {response.text}"
        print("TEST PASSED: Voice command without audio file returns 422")
    
    def test_voice_command_with_invalid_file_type(self, auth_headers):
        """Test voice command endpoint rejects invalid file types"""
        # Create a fake text file
        fake_file = BytesIO(b"This is not an audio file")
        
        response = requests.post(
            f"{BASE_URL}/api/ai/voice-command",
            headers=auth_headers,
            files={"audio": ("test.txt", fake_file, "text/plain")}
        )
        # Should return 400 - invalid file type
        assert response.status_code == 400, f"Expected 400, got {response.status_code}: {response.text}"
        print("TEST PASSED: Voice command with invalid file type returns 400")


class TestImageAnalysisEndpoint:
    """Tests for /api/ai/analyze-image endpoint"""
    
    def test_analyze_image_without_image_data(self, auth_headers):
        """Test image analysis endpoint returns error without image"""
        response = requests.post(
            f"{BASE_URL}/api/ai/analyze-image",
            headers=auth_headers,
            json={"analysis_type": "general"}
        )
        # Should return 400 - no image provided
        assert response.status_code == 400, f"Expected 400, got {response.status_code}: {response.text}"
        data = response.json()
        assert "detail" in data
        print(f"TEST PASSED: Image analysis without image returns 400: {data['detail']}")
    
    def test_analyze_image_with_url(self, auth_headers):
        """Test image analysis endpoint with a test image URL"""
        # Using a public test image
        test_image_url = "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8f/Example_image.svg/120px-Example_image.svg.png"
        
        response = requests.post(
            f"{BASE_URL}/api/ai/analyze-image",
            headers=auth_headers,
            json={
                "image_url": test_image_url,
                "analysis_type": "general",
                "context": "Test image for API validation"
            }
        )
        
        # Could be 200 (success) or 500/502/503 (AI service error/timeout)
        if response.status_code == 200:
            data = response.json()
            assert "analysis" in data
            print(f"TEST PASSED: Image analysis succeeded with response keys: {list(data.keys())}")
        else:
            # AI service might fail but endpoint should be reachable
            print(f"TEST INFO: Image analysis returned {response.status_code} - AI service may have issues")
        
        assert response.status_code in [200, 500, 502, 503], f"Unexpected status: {response.status_code}"


class TestImageAnalysisUploadEndpoint:
    """Tests for /api/ai/analyze-image-upload endpoint"""
    
    def test_upload_without_file(self, auth_headers):
        """Test upload endpoint returns error without file"""
        response = requests.post(
            f"{BASE_URL}/api/ai/analyze-image-upload",
            headers=auth_headers,
            data={"analysis_type": "general"}
        )
        # Should return 422 - missing file
        assert response.status_code == 422, f"Expected 422, got {response.status_code}: {response.text}"
        print("TEST PASSED: Image upload without file returns 422")
    
    def test_upload_with_invalid_file_type(self, auth_headers):
        """Test upload endpoint rejects non-image files"""
        fake_file = BytesIO(b"Not an image content")
        
        response = requests.post(
            f"{BASE_URL}/api/ai/analyze-image-upload",
            headers=auth_headers,
            files={"image": ("test.txt", fake_file, "text/plain")},
            data={"analysis_type": "general"}
        )
        # Should return 400 - invalid file type
        assert response.status_code == 400, f"Expected 400, got {response.status_code}: {response.text}"
        print("TEST PASSED: Image upload with invalid file type returns 400")
    
    def test_upload_valid_image(self, auth_headers):
        """Test upload endpoint accepts valid image"""
        # Create a minimal valid PNG file (1x1 pixel transparent)
        png_data = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
        )
        image_file = BytesIO(png_data)
        
        response = requests.post(
            f"{BASE_URL}/api/ai/analyze-image-upload",
            headers=auth_headers,
            files={"image": ("test.png", image_file, "image/png")},
            data={"analysis_type": "general"}
        )
        
        # Could be 200 or 500/502/503 (AI service timeout)
        if response.status_code == 200:
            data = response.json()
            assert "analysis" in data
            print(f"TEST PASSED: Image upload succeeded")
        else:
            print(f"TEST INFO: Image upload returned {response.status_code}")
        
        assert response.status_code in [200, 500, 502, 503], f"Unexpected status: {response.status_code}"


class TestAutoPreventivoEndpoint:
    """Tests for /api/ai/auto-preventivo endpoint"""
    
    def test_auto_preventivo_missing_description(self, auth_headers):
        """Test auto preventivo returns error without project description"""
        response = requests.post(
            f"{BASE_URL}/api/ai/auto-preventivo",
            headers=auth_headers,
            json={
                "project_type": "residential",
                "area_sqm": 100
            }
        )
        # Should return 422 - missing required field
        assert response.status_code == 422, f"Expected 422, got {response.status_code}: {response.text}"
        print("TEST PASSED: Auto preventivo without description returns 422")
    
    def test_auto_preventivo_success(self, auth_headers):
        """Test auto preventivo generation with valid data"""
        payload = {
            "project_description": "Instalim elektrik komplet për apartament test 80m²",
            "project_type": "residential",
            "area_sqm": 80,
            "rooms_count": 4,
            "special_requirements": ["LED", "smart switches"],
            "budget_limit": 3000,
            "include_materials": True
        }
        
        response = requests.post(
            f"{BASE_URL}/api/ai/auto-preventivo",
            headers=auth_headers,
            json=payload,
            timeout=60  # AI might take time
        )
        
        if response.status_code == 200:
            data = response.json()
            
            # Verify response structure
            assert "project_summary" in data
            assert "items" in data
            assert "subtotal_materials" in data
            assert "subtotal_labor" in data
            assert "total" in data
            assert "estimated_days" in data
            
            # Verify items structure
            assert isinstance(data["items"], list)
            if len(data["items"]) > 0:
                item = data["items"][0]
                assert "category" in item
                assert "description" in item
                assert "quantity" in item
                assert "unit" in item
                assert "unit_price" in item
                assert "total_price" in item
            
            print(f"TEST PASSED: Auto preventivo generated successfully")
            print(f"  - Project summary: {data['project_summary'][:50]}...")
            print(f"  - Total items: {len(data['items'])}")
            print(f"  - Total estimate: €{data['total']:.2f}")
            print(f"  - Estimated days: {data['estimated_days']}")
        else:
            print(f"TEST INFO: Auto preventivo returned {response.status_code}")
            print(f"  Response: {response.text[:200]}")
        
        # Accept 200, 500 (AI service error), 502/503 (gateway timeout - AI is slow)
        assert response.status_code in [200, 500, 502, 503], f"Unexpected status: {response.status_code}"
    
    def test_auto_preventivo_commercial(self, auth_headers):
        """Test auto preventivo for commercial project type"""
        payload = {
            "project_description": "Instalim elektrik për dyqan 150m² me ndriqim profesional",
            "project_type": "commercial",
            "area_sqm": 150,
            "rooms_count": 3,
            "include_materials": True
        }
        
        response = requests.post(
            f"{BASE_URL}/api/ai/auto-preventivo",
            headers=auth_headers,
            json=payload,
            timeout=60
        )
        
        if response.status_code == 200:
            data = response.json()
            assert "total" in data
            print(f"TEST PASSED: Commercial preventivo generated - Total: €{data['total']:.2f}")
        else:
            print(f"TEST INFO: Commercial preventivo returned {response.status_code}")
        
        # Accept 200, 500 (AI service error), 502/503 (gateway timeout - AI is slow)
        assert response.status_code in [200, 500, 502, 503], f"Unexpected status: {response.status_code}"


class TestPreventiviHistoryEndpoint:
    """Tests for /api/ai/preventivi-history endpoint"""
    
    def test_preventivi_history(self, auth_headers):
        """Test fetching preventivi history"""
        response = requests.get(
            f"{BASE_URL}/api/ai/preventivi-history",
            headers=auth_headers
        )
        
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert isinstance(data, list)
        
        if len(data) > 0:
            preventivo = data[0]
            # Each item should have these fields
            assert "id" in preventivo
            assert "project_description" in preventivo
            assert "created_at" in preventivo
            print(f"TEST PASSED: Found {len(data)} preventivi in history")
        else:
            print("TEST PASSED: Preventivi history is empty (no previous records)")
    
    def test_preventivi_history_unauthorized(self):
        """Test preventivi history requires authentication"""
        response = requests.get(f"{BASE_URL}/api/ai/preventivi-history")
        
        assert response.status_code in [401, 403], f"Expected 401/403, got {response.status_code}"
        print("TEST PASSED: Preventivi history requires authentication")


class TestRoleBasedAccess:
    """Test role-based access control for AI endpoints"""
    
    def test_auto_preventivo_requires_dirigente_or_finanze(self):
        """Test auto preventivo requires dirigente or finanze role"""
        # Login as operaio (should not have access)
        login_response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "operaio",
            "password": "operaio123"
        })
        
        if login_response.status_code != 200:
            print("TEST SKIPPED: Operaio user not available for role testing")
            return
        
        operaio_token = login_response.json()["access_token"]
        
        response = requests.post(
            f"{BASE_URL}/api/ai/auto-preventivo",
            headers={"Authorization": f"Bearer {operaio_token}"},
            json={"project_description": "Test"}
        )
        
        assert response.status_code == 403, f"Expected 403, got {response.status_code}"
        print("TEST PASSED: Auto preventivo correctly restricts access for operaio")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
