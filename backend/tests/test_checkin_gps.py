"""
Test suite for GPS Check-in feature endpoints
Tests the following endpoints:
- POST /api/check-in - Register arrival with GPS coordinates
- POST /api/check-out - Register departure and calculate worked hours
- GET /api/check-in/status - Check current check-in status
- GET /api/check-in/today - Get today's attendance data for map view
"""

import pytest
import requests
import os
from datetime import datetime

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
DIRIGENTE_CREDS = {"username": "dirigente", "password": "dirigente123"}
OPERAIO_CREDS = {"username": "operaio", "password": "string"}

# Test coordinates (Rome area - can be adjusted for cantiere location)
TEST_LATITUDE = 41.9028
TEST_LONGITUDE = 12.4964
TEST_ACCURACY = 10.0

@pytest.fixture(scope="module")
def dirigente_token():
    """Get authentication token for dirigente user"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json=DIRIGENTE_CREDS)
    assert response.status_code == 200, f"Dirigente login failed: {response.text}"
    return response.json()["access_token"]

@pytest.fixture(scope="module")
def operaio_token():
    """Get authentication token for operaio user"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json=OPERAIO_CREDS)
    assert response.status_code == 200, f"Operaio login failed: {response.text}"
    return response.json()["access_token"]

@pytest.fixture(scope="module")
def operaio_user(operaio_token):
    """Get operaio user data"""
    response = requests.get(
        f"{BASE_URL}/api/auth/me",
        headers={"Authorization": f"Bearer {operaio_token}"}
    )
    assert response.status_code == 200
    return response.json()

@pytest.fixture(scope="module")
def test_cantiere(dirigente_token):
    """Create a test cantiere with GPS coordinates for check-in testing"""
    cantiere_data = {
        "name": "TEST_Cantiere_CheckIn_GPS",
        "address": "Via Test 123, Roma",
        "client_name": "Test Client",
        "latitude": TEST_LATITUDE,
        "longitude": TEST_LONGITUDE,
        "description": "Test cantiere for GPS check-in testing"
    }
    response = requests.post(
        f"{BASE_URL}/api/cantieri",
        json=cantiere_data,
        headers={"Authorization": f"Bearer {dirigente_token}"}
    )
    assert response.status_code == 200, f"Failed to create test cantiere: {response.text}"
    return response.json()

@pytest.fixture(scope="module")
def test_assignment(dirigente_token, test_cantiere, operaio_user):
    """Create an assignment for operaio to the test cantiere for today"""
    today = datetime.now().strftime("%Y-%m-%d")
    assignment_data = {
        "cantiere_id": test_cantiere["id"],
        "operaio_id": operaio_user["id"],
        "date": today,
        "hours_worked": 8.0,
        "notes": "Test assignment for GPS check-in"
    }
    response = requests.post(
        f"{BASE_URL}/api/assegnazioni",
        json=assignment_data,
        headers={"Authorization": f"Bearer {dirigente_token}"}
    )
    # May already exist, so accept 200 or 400 (duplicate)
    if response.status_code not in [200, 400]:
        pytest.fail(f"Failed to create assignment: {response.text}")
    return assignment_data


class TestCheckInEndpoints:
    """Test suite for check-in GPS endpoints"""
    
    def test_get_checkin_status_no_checkin(self, operaio_token, test_assignment):
        """Test GET /api/check-in/status when no check-in exists"""
        response = requests.get(
            f"{BASE_URL}/api/check-in/status",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        assert response.status_code == 200, f"Status check failed: {response.text}"
        data = response.json()
        
        # Should return status with has_checkin field
        assert "has_checkin" in data
        print(f"Check-in status response: {data}")
        
    def test_checkin_with_valid_location(self, operaio_token, test_assignment):
        """Test POST /api/check-in with valid GPS location near cantiere"""
        # First, clear any existing check-in for today (via checkout if active)
        status_response = requests.get(
            f"{BASE_URL}/api/check-in/status",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        status_data = status_response.json()
        
        # If there's an active check-in, do checkout first
        if status_data.get("has_checkin") and status_data.get("status") == "active":
            checkout_response = requests.post(
                f"{BASE_URL}/api/check-out",
                json={
                    "latitude": TEST_LATITUDE,
                    "longitude": TEST_LONGITUDE,
                    "accuracy": TEST_ACCURACY
                },
                headers={"Authorization": f"Bearer {operaio_token}"}
            )
            # If completed for today, we can't do another check-in
            if status_data.get("status") == "completed":
                pytest.skip("Check-in already completed for today")
        
        # Skip if already completed
        if status_data.get("has_checkin") and status_data.get("status") == "completed":
            pytest.skip("Check-in already completed for today, can't test new check-in")
        
        # Now do check-in with coordinates near the cantiere
        checkin_data = {
            "latitude": TEST_LATITUDE,
            "longitude": TEST_LONGITUDE,
            "accuracy": TEST_ACCURACY
        }
        response = requests.post(
            f"{BASE_URL}/api/check-in",
            json=checkin_data,
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        
        if response.status_code == 400:
            # Could be "already checked in" or "no assignment"
            print(f"Check-in returned 400: {response.text}")
            assert "detail" in response.json()
            return
            
        assert response.status_code == 200, f"Check-in failed: {response.text}"
        data = response.json()
        
        # Verify response structure
        assert "id" in data
        assert "user_id" in data
        assert "cantiere_id" in data
        assert "check_in_time" in data
        assert "check_in_latitude" in data
        assert "check_in_longitude" in data
        assert data["status"] == "active"
        
        print(f"Check-in successful: {data['id']}, cantiere: {data.get('cantiere_name')}")
        
        if data.get("warning_message"):
            print(f"Warning: {data['warning_message']}")
        
    def test_checkin_status_with_active_checkin(self, operaio_token):
        """Test GET /api/check-in/status when check-in is active"""
        response = requests.get(
            f"{BASE_URL}/api/check-in/status",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        
        print(f"Status with active check-in: {data}")
        
        if data.get("has_checkin") and data.get("status") == "active":
            assert "checkin" in data
            assert "elapsed_hours" in data
            
    def test_checkout(self, operaio_token):
        """Test POST /api/check-out to register exit"""
        # First check status
        status_response = requests.get(
            f"{BASE_URL}/api/check-in/status",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        status_data = status_response.json()
        
        if not status_data.get("has_checkin"):
            pytest.skip("No check-in to check out from")
            
        if status_data.get("status") == "completed":
            pytest.skip("Check-in already completed")
            
        if status_data.get("status") != "active":
            pytest.skip("No active check-in to checkout from")
        
        checkout_data = {
            "latitude": TEST_LATITUDE + 0.001,  # Slightly different location for checkout
            "longitude": TEST_LONGITUDE + 0.001,
            "accuracy": TEST_ACCURACY
        }
        response = requests.post(
            f"{BASE_URL}/api/check-out",
            json=checkout_data,
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        
        assert response.status_code == 200, f"Check-out failed: {response.text}"
        data = response.json()
        
        # Verify response
        assert "hours_worked" in data
        assert data["hours_worked"] >= 0
        
        print(f"Check-out successful: {data.get('hours_worked', 0):.2f} hours worked")
        
    def test_checkout_without_checkin(self, operaio_token):
        """Test POST /api/check-out without active check-in"""
        # First verify there's no active check-in
        status_response = requests.get(
            f"{BASE_URL}/api/check-in/status",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        status_data = status_response.json()
        
        if status_data.get("has_checkin") and status_data.get("status") == "active":
            pytest.skip("Active check-in exists, can't test checkout without checkin")
        
        checkout_data = {
            "latitude": TEST_LATITUDE,
            "longitude": TEST_LONGITUDE,
            "accuracy": TEST_ACCURACY
        }
        response = requests.post(
            f"{BASE_URL}/api/check-out",
            json=checkout_data,
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        
        # Should return 400 with error message
        assert response.status_code == 400
        data = response.json()
        assert "detail" in data
        print(f"Expected error on checkout without checkin: {data['detail']}")


class TestCheckInTodayEndpoint:
    """Test the GET /api/check-in/today endpoint (dirigente only)"""
    
    def test_get_today_checkins_as_dirigente(self, dirigente_token):
        """Test GET /api/check-in/today as dirigente"""
        response = requests.get(
            f"{BASE_URL}/api/check-in/today",
            headers={"Authorization": f"Bearer {dirigente_token}"}
        )
        assert response.status_code == 200, f"Get today check-ins failed: {response.text}"
        data = response.json()
        
        # Verify response structure
        assert "date" in data
        assert "active" in data
        assert "completed" in data
        assert "warnings" in data
        
        assert isinstance(data["active"], list)
        assert isinstance(data["completed"], list)
        assert isinstance(data["warnings"], list)
        
        print(f"Today's check-ins: {len(data['active'])} active, {len(data['completed'])} completed, {len(data['warnings'])} warnings")
        
    def test_get_today_checkins_as_operaio_forbidden(self, operaio_token):
        """Test that operaio cannot access GET /api/check-in/today"""
        response = requests.get(
            f"{BASE_URL}/api/check-in/today",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        # Should be forbidden (403)
        assert response.status_code == 403, f"Expected 403, got {response.status_code}"


class TestCheckInWithDistantLocation:
    """Test check-in with location far from cantiere (should generate warning)"""
    
    def test_checkin_far_from_cantiere(self, operaio_token, test_assignment):
        """Test check-in with GPS location far from assigned cantiere"""
        # First check status
        status_response = requests.get(
            f"{BASE_URL}/api/check-in/status",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        status_data = status_response.json()
        
        if status_data.get("has_checkin"):
            pytest.skip("Check-in already exists for today")
        
        # Use coordinates far from the cantiere (10km away - should trigger warning)
        far_latitude = TEST_LATITUDE + 0.1  # ~10km away
        far_longitude = TEST_LONGITUDE + 0.1
        
        checkin_data = {
            "latitude": far_latitude,
            "longitude": far_longitude,
            "accuracy": TEST_ACCURACY
        }
        response = requests.post(
            f"{BASE_URL}/api/check-in",
            json=checkin_data,
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        
        if response.status_code == 400:
            print(f"Check-in returned 400 (expected if no assignment): {response.text}")
            return
            
        assert response.status_code == 200, f"Check-in failed: {response.text}"
        data = response.json()
        
        # Should have warning message about distance
        print(f"Check-in response: is_valid_location={data.get('is_valid_location')}, warning={data.get('warning_message')}")
        
        # If cantiere has GPS coordinates, should show warning
        if data.get("cantiere_latitude") and data.get("cantiere_longitude"):
            assert data.get("is_valid_location") == False or data.get("warning_message") is not None


class TestCheckInHistory:
    """Test check-in history endpoint"""
    
    def test_get_checkin_history_as_dirigente(self, dirigente_token):
        """Test GET /api/check-in/history as dirigente"""
        response = requests.get(
            f"{BASE_URL}/api/check-in/history",
            headers={"Authorization": f"Bearer {dirigente_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Check-in history count: {len(data)}")
        
    def test_get_own_checkin_history_as_operaio(self, operaio_token):
        """Test that operaio can see only their own check-in history"""
        response = requests.get(
            f"{BASE_URL}/api/check-in/history",
            headers={"Authorization": f"Bearer {operaio_token}"}
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"Operaio's check-in history count: {len(data)}")


# Cleanup fixture to be run at module end
@pytest.fixture(scope="module", autouse=True)
def cleanup(request, dirigente_token):
    """Cleanup test data after all tests"""
    yield
    # Delete test cantiere
    try:
        response = requests.get(
            f"{BASE_URL}/api/cantieri",
            headers={"Authorization": f"Bearer {dirigente_token}"}
        )
        if response.status_code == 200:
            cantieri = response.json()
            for c in cantieri:
                if c.get("name", "").startswith("TEST_"):
                    requests.delete(
                        f"{BASE_URL}/api/cantieri/{c['id']}",
                        headers={"Authorization": f"Bearer {dirigente_token}"}
                    )
                    print(f"Cleaned up test cantiere: {c['name']}")
    except Exception as e:
        print(f"Cleanup error: {e}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
