"""
Cloudinary Integration Tests
Tests for:
- /api/cloudinary/signature - Generate upload signature
- /api/cloudinary/upload-complete - Register completed upload
- /api/cloudinary/media/{entity_type}/{entity_id} - Get media for entity
- /api/cloudinary/media/{upload_id} DELETE - Delete media
"""

import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')


class TestCloudinaryEndpoints:
    """Test Cloudinary API endpoints"""
    
    @pytest.fixture(scope="class")
    def auth_headers(self):
        """Login and get auth token"""
        login_res = requests.post(
            f"{BASE_URL}/api/auth/login",
            json={"username": "dirigente", "password": "dirigente123"}
        )
        if login_res.status_code != 200:
            pytest.skip("Authentication failed")
        token = login_res.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}
    
    @pytest.fixture(scope="class")
    def test_cantiere(self, auth_headers):
        """Get or create a test cantiere"""
        # Get existing cantieri
        res = requests.get(f"{BASE_URL}/api/cantieri", headers=auth_headers)
        if res.status_code == 200 and len(res.data if hasattr(res, 'data') else res.json()) > 0:
            return res.json()[0]
        
        # Create a new cantiere if none exists
        cantiere_data = {
            "name": f"TEST_Cloudinary_Cantiere_{uuid.uuid4().hex[:8]}",
            "address": "Test Address",
            "client_name": "Test Client"
        }
        create_res = requests.post(
            f"{BASE_URL}/api/cantieri",
            json=cantiere_data,
            headers=auth_headers
        )
        if create_res.status_code in [200, 201]:
            return create_res.json()
        pytest.skip("Could not create test cantiere")
    
    @pytest.fixture(scope="class")
    def test_vehicle(self, auth_headers):
        """Get or create a test vehicle"""
        res = requests.get(f"{BASE_URL}/api/vehicles", headers=auth_headers)
        if res.status_code == 200 and len(res.json()) > 0:
            return res.json()[0]
        
        # Create a new vehicle if none exists
        vehicle_data = {
            "marka": "TEST",
            "modello": "CloudinaryTest",
            "targa": f"TEST{uuid.uuid4().hex[:4].upper()}"
        }
        create_res = requests.post(
            f"{BASE_URL}/api/vehicles",
            json=vehicle_data,
            headers=auth_headers
        )
        if create_res.status_code in [200, 201]:
            return create_res.json()
        pytest.skip("Could not create test vehicle")
    
    @pytest.fixture(scope="class")
    def test_user(self, auth_headers):
        """Get a test user"""
        res = requests.get(f"{BASE_URL}/api/users", headers=auth_headers)
        if res.status_code == 200 and len(res.json()) > 0:
            return res.json()[0]
        pytest.skip("No users found")

    # ============ SIGNATURE ENDPOINT TESTS ============
    
    def test_signature_for_cantieri_folder(self, auth_headers, test_cantiere):
        """Test signature generation for cantieri folder"""
        cantiere_id = test_cantiere["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/signature",
            params={"folder": f"cantieri/{cantiere_id}", "resource_type": "image"},
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
        
        data = res.json()
        assert "signature" in data, "Response missing 'signature'"
        assert "timestamp" in data, "Response missing 'timestamp'"
        assert "cloud_name" in data, "Response missing 'cloud_name'"
        assert "api_key" in data, "Response missing 'api_key'"
        assert "folder" in data, "Response missing 'folder'"
        assert data["folder"] == f"cantieri/{cantiere_id}"
        assert data["cloud_name"] == "dgwrfmpao"  # Verify cloud name
        
        print(f"✅ Cloudinary signature generated for cantieri/{cantiere_id}")
    
    def test_signature_for_lavoratori_folder(self, auth_headers, test_user):
        """Test signature generation for lavoratori folder"""
        user_id = test_user["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/signature",
            params={"folder": f"lavoratori/{user_id}", "resource_type": "image"},
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        
        data = res.json()
        assert data["folder"] == f"lavoratori/{user_id}"
        print(f"✅ Cloudinary signature generated for lavoratori/{user_id}")
    
    def test_signature_for_veicoli_folder(self, auth_headers, test_vehicle):
        """Test signature generation for veicoli folder"""
        vehicle_id = test_vehicle["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/signature",
            params={"folder": f"veicoli/{vehicle_id}", "resource_type": "image"},
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        
        data = res.json()
        assert data["folder"] == f"veicoli/{vehicle_id}"
        print(f"✅ Cloudinary signature generated for veicoli/{vehicle_id}")
    
    def test_signature_for_documenti_folder(self, auth_headers, test_cantiere):
        """Test signature generation for documenti folder"""
        cantiere_id = test_cantiere["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/signature",
            params={"folder": f"documenti/cantieri/{cantiere_id}", "resource_type": "raw"},
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        
        data = res.json()
        assert "documenti/" in data["folder"]
        assert data["resource_type"] == "raw"
        print(f"✅ Cloudinary signature generated for documenti/cantieri/{cantiere_id}")
    
    def test_signature_invalid_folder_rejected(self, auth_headers):
        """Test that invalid folder paths are rejected"""
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/signature",
            params={"folder": "invalid/folder/path", "resource_type": "image"},
            headers=auth_headers
        )
        
        assert res.status_code == 400, f"Expected 400 for invalid folder, got {res.status_code}"
        print("✅ Invalid folder path correctly rejected")
    
    def test_signature_requires_auth(self):
        """Test that signature endpoint requires authentication"""
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/signature",
            params={"folder": "cantieri/test", "resource_type": "image"}
        )
        
        assert res.status_code == 403, f"Expected 403 without auth, got {res.status_code}"
        print("✅ Signature endpoint correctly requires authentication")

    # ============ UPLOAD-COMPLETE ENDPOINT TESTS ============
    
    def test_register_upload_for_cantiere(self, auth_headers, test_cantiere):
        """Test registering a completed upload for cantiere"""
        cantiere_id = test_cantiere["id"]
        test_public_id = f"cantieri/{cantiere_id}/test_image_{uuid.uuid4().hex[:8]}"
        test_url = f"https://res.cloudinary.com/dgwrfmpao/image/upload/{test_public_id}.jpg"
        
        res = requests.post(
            f"{BASE_URL}/api/cloudinary/upload-complete",
            params={
                "public_id": test_public_id,
                "secure_url": test_url,
                "resource_type": "image",
                "entity_type": "cantiere",
                "entity_id": cantiere_id,
                "file_type": "photo",
                "description": "Test photo upload"
            },
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
        
        data = res.json()
        assert data["success"] == True
        assert "upload" in data
        assert data["upload"]["entity_type"] == "cantiere"
        assert data["upload"]["entity_id"] == cantiere_id
        
        print(f"✅ Upload registered for cantiere {cantiere_id}")
        return data["upload"]["id"]
    
    def test_register_upload_for_vehicle(self, auth_headers, test_vehicle):
        """Test registering a completed upload for vehicle"""
        vehicle_id = test_vehicle["id"]
        test_public_id = f"veicoli/{vehicle_id}/test_photo_{uuid.uuid4().hex[:8]}"
        test_url = f"https://res.cloudinary.com/dgwrfmpao/image/upload/{test_public_id}.jpg"
        
        res = requests.post(
            f"{BASE_URL}/api/cloudinary/upload-complete",
            params={
                "public_id": test_public_id,
                "secure_url": test_url,
                "resource_type": "image",
                "entity_type": "vehicle",
                "entity_id": vehicle_id,
                "file_type": "photo",
                "description": "Vehicle test photo"
            },
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        assert res.json()["success"] == True
        print(f"✅ Upload registered for vehicle {vehicle_id}")
    
    def test_register_profile_photo_for_user(self, auth_headers, test_user):
        """Test registering a profile photo for user"""
        user_id = test_user["id"]
        test_public_id = f"lavoratori/{user_id}/profile_{uuid.uuid4().hex[:8]}"
        test_url = f"https://res.cloudinary.com/dgwrfmpao/image/upload/{test_public_id}.jpg"
        
        res = requests.post(
            f"{BASE_URL}/api/cloudinary/upload-complete",
            params={
                "public_id": test_public_id,
                "secure_url": test_url,
                "resource_type": "image",
                "entity_type": "user",
                "entity_id": user_id,
                "file_type": "profile_photo",
                "description": "Profile photo"
            },
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        assert res.json()["success"] == True
        print(f"✅ Profile photo registered for user {user_id}")

    # ============ GET MEDIA ENDPOINT TESTS ============
    
    def test_get_cantiere_media(self, auth_headers, test_cantiere):
        """Test getting media for a cantiere"""
        cantiere_id = test_cantiere["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/media/cantiere/{cantiere_id}",
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        
        data = res.json()
        assert isinstance(data, list)
        
        # After our test upload, there should be at least one item
        print(f"✅ Found {len(data)} media items for cantiere {cantiere_id}")
    
    def test_get_vehicle_media(self, auth_headers, test_vehicle):
        """Test getting media for a vehicle"""
        vehicle_id = test_vehicle["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/media/vehicle/{vehicle_id}",
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        
        data = res.json()
        assert isinstance(data, list)
        print(f"✅ Found {len(data)} media items for vehicle {vehicle_id}")
    
    def test_get_user_media(self, auth_headers, test_user):
        """Test getting media for a user"""
        user_id = test_user["id"]
        
        res = requests.get(
            f"{BASE_URL}/api/cloudinary/media/user/{user_id}",
            headers=auth_headers
        )
        
        assert res.status_code == 200, f"Expected 200, got {res.status_code}"
        
        data = res.json()
        assert isinstance(data, list)
        print(f"✅ Found {len(data)} media items for user {user_id}")

    # ============ DELETE MEDIA ENDPOINT TESTS ============
    
    def test_delete_media(self, auth_headers, test_cantiere):
        """Test deleting a media item"""
        cantiere_id = test_cantiere["id"]
        
        # First, register a test upload that we can delete
        test_public_id = f"cantieri/{cantiere_id}/delete_test_{uuid.uuid4().hex[:8]}"
        test_url = f"https://res.cloudinary.com/dgwrfmpao/image/upload/{test_public_id}.jpg"
        
        register_res = requests.post(
            f"{BASE_URL}/api/cloudinary/upload-complete",
            params={
                "public_id": test_public_id,
                "secure_url": test_url,
                "resource_type": "image",
                "entity_type": "cantiere",
                "entity_id": cantiere_id,
                "file_type": "photo",
                "description": "Delete test photo"
            },
            headers=auth_headers
        )
        
        assert register_res.status_code == 200
        upload_id = register_res.json()["upload"]["id"]
        
        # Now delete the upload
        delete_res = requests.delete(
            f"{BASE_URL}/api/cloudinary/media/{upload_id}",
            headers=auth_headers
        )
        
        assert delete_res.status_code == 200, f"Expected 200, got {delete_res.status_code}: {delete_res.text}"
        assert delete_res.json()["success"] == True
        
        # Verify it's gone from media list
        verify_res = requests.get(
            f"{BASE_URL}/api/cloudinary/media/cantiere/{cantiere_id}",
            headers=auth_headers
        )
        media_list = verify_res.json()
        upload_ids = [m.get("id") for m in media_list]
        assert upload_id not in upload_ids, "Deleted upload still in media list"
        
        print(f"✅ Media item {upload_id} successfully deleted")
    
    def test_delete_nonexistent_media_returns_404(self, auth_headers):
        """Test deleting non-existent media returns 404"""
        fake_id = f"nonexistent_{uuid.uuid4().hex}"
        
        res = requests.delete(
            f"{BASE_URL}/api/cloudinary/media/{fake_id}",
            headers=auth_headers
        )
        
        assert res.status_code == 404, f"Expected 404 for non-existent media, got {res.status_code}"
        print("✅ Delete non-existent media correctly returns 404")


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
