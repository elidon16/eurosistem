"""
Test suite for Vehicle GPS Tracking and Smart Notifications System
Tests the new features added for EUROSISTEM:
- GPS Tracking for vehicles
- Smart Notifications with priority and filtering
- Smart Alerts trigger functionality
"""
import pytest
import requests
import os
import uuid

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')


class TestAuthentication:
    """Authentication tests"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        """Get authentication token for dirigente user"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        data = response.json()
        assert "access_token" in data
        return data["access_token"]
    
    def test_login_success(self):
        """Test login with valid credentials"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200
        data = response.json()
        assert "access_token" in data
        assert "user" in data
        assert data["user"]["role"] == "dirigente"
        print("LOGIN SUCCESS: Authenticated as dirigente")


class TestVehicleGPSTracking:
    """Vehicle GPS Tracking endpoint tests"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def headers(self, auth_token):
        return {"Authorization": f"Bearer {auth_token}"}
    
    @pytest.fixture(scope="class")
    def vehicle_id(self, headers):
        """Get a vehicle ID to test with"""
        response = requests.get(f"{BASE_URL}/api/vehicles", headers=headers)
        assert response.status_code == 200
        vehicles = response.json()
        if vehicles:
            return vehicles[0]["id"]
        return None

    def test_get_all_vehicles_gps(self, headers):
        """GET /api/vehicles/gps/all - Get all vehicle GPS positions"""
        response = requests.get(f"{BASE_URL}/api/vehicles/gps/all", headers=headers)
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        print(f"GPS ALL: Found {len(data)} vehicles with GPS status")
        
        # Verify response structure for each vehicle
        for v in data:
            assert "vehicle_id" in v
            assert "targa" in v
            assert "status" in v
            # Status should be one of: moving, stopped, idle, offline, unknown
            assert v["status"] in ["moving", "stopped", "idle", "offline", "unknown"]
        
        return data

    def test_update_vehicle_gps(self, headers, vehicle_id):
        """POST /api/vehicles/{id}/gps - Update vehicle GPS position"""
        if not vehicle_id:
            pytest.skip("No vehicle available for testing")
        
        # Update GPS position
        gps_data = {
            "latitude": 41.3275,
            "longitude": 19.8187,
            "speed": 45.5,
            "heading": 180.0,
            "accuracy": 5.0,
            "ignition_on": True
        }
        
        response = requests.post(
            f"{BASE_URL}/api/vehicles/{vehicle_id}/gps",
            json=gps_data,
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        assert "message" in data
        assert "status" in data
        # Since speed > 5, status should be "moving"
        assert data["status"] == "moving"
        print(f"GPS UPDATE: Vehicle {vehicle_id} updated with status {data['status']}")
    
    def test_update_vehicle_gps_stopped(self, headers, vehicle_id):
        """POST /api/vehicles/{id}/gps - Update GPS with stopped status"""
        if not vehicle_id:
            pytest.skip("No vehicle available for testing")
        
        gps_data = {
            "latitude": 41.3280,
            "longitude": 19.8190,
            "speed": 0,
            "ignition_on": False
        }
        
        response = requests.post(
            f"{BASE_URL}/api/vehicles/{vehicle_id}/gps",
            json=gps_data,
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        # Speed = 0 and ignition off = stopped
        assert data["status"] == "stopped"
        print(f"GPS UPDATE STOPPED: Vehicle status = {data['status']}")

    def test_get_vehicle_gps_history(self, headers, vehicle_id):
        """GET /api/vehicles/{id}/gps/history - Get vehicle GPS history"""
        if not vehicle_id:
            pytest.skip("No vehicle available for testing")
        
        response = requests.get(
            f"{BASE_URL}/api/vehicles/{vehicle_id}/gps/history?hours=24",
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "vehicle" in data
        assert "period" in data
        assert "statistics" in data
        assert "history" in data
        
        # Verify statistics
        stats = data["statistics"]
        assert "total_points" in stats
        assert "total_distance_km" in stats
        assert "total_moving_minutes" in stats
        assert "max_speed_kmh" in stats
        
        print(f"GPS HISTORY: Vehicle {vehicle_id} has {stats['total_points']} GPS points")
        print(f"  - Distance: {stats['total_distance_km']} km")
        print(f"  - Max Speed: {stats['max_speed_kmh']} km/h")

    def test_get_vehicle_gps_history_not_found(self, headers):
        """GET /api/vehicles/{id}/gps/history - Non-existent vehicle"""
        response = requests.get(
            f"{BASE_URL}/api/vehicles/nonexistent-id/gps/history",
            headers=headers
        )
        assert response.status_code == 404

    def test_get_today_trips(self, headers):
        """GET /api/vehicles/gps/trips/today - Get today's trip summary"""
        response = requests.get(f"{BASE_URL}/api/vehicles/gps/trips/today", headers=headers)
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "date" in data
        assert "total_vehicles_tracked" in data
        assert "trips" in data
        assert isinstance(data["trips"], list)
        
        print(f"TODAY TRIPS: {data['total_vehicles_tracked']} vehicles tracked on {data['date']}")
        
        for trip in data["trips"]:
            assert "vehicle_id" in trip
            assert "targa" in trip
            assert "total_points" in trip
            assert "max_speed" in trip
        
        return data


class TestSmartNotifications:
    """Smart Notifications System endpoint tests"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def headers(self, auth_token):
        return {"Authorization": f"Bearer {auth_token}"}

    def test_get_smart_notifications(self, headers):
        """GET /api/smart-notifications - Get notifications list"""
        response = requests.get(
            f"{BASE_URL}/api/smart-notifications?limit=100",
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        assert isinstance(data, list)
        
        print(f"SMART NOTIFICATIONS: Found {len(data)} notifications")
        
        # Verify notification structure
        for n in data:
            assert "id" in n
            assert "title" in n
            assert "message" in n
            assert "type" in n
            assert "priority" in n
            assert "is_read" in n
            assert "created_at" in n
        
        return data

    def test_get_smart_notifications_unread_only(self, headers):
        """GET /api/smart-notifications - Filter unread only"""
        response = requests.get(
            f"{BASE_URL}/api/smart-notifications?unread_only=true",
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        
        # All returned should be unread
        for n in data:
            assert n.get("is_read") == False
        
        print(f"SMART NOTIFICATIONS UNREAD: {len(data)} unread notifications")

    def test_get_notifications_summary(self, headers):
        """GET /api/smart-notifications/summary - Get summary"""
        response = requests.get(
            f"{BASE_URL}/api/smart-notifications/summary",
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "total_unread" in data
        assert "by_priority" in data
        assert "by_type" in data
        
        # Verify priority breakdown
        priorities = data["by_priority"]
        assert "critical" in priorities
        assert "high" in priorities
        assert "medium" in priorities
        assert "low" in priorities
        
        print(f"NOTIFICATIONS SUMMARY:")
        print(f"  - Total Unread: {data['total_unread']}")
        print(f"  - Critical: {priorities['critical']}, High: {priorities['high']}")
        print(f"  - Medium: {priorities['medium']}, Low: {priorities['low']}")
        
        return data

    def test_trigger_smart_alerts_check(self, headers):
        """POST /api/smart-alerts/check - Trigger alerts check"""
        response = requests.post(
            f"{BASE_URL}/api/smart-alerts/check",
            json={},
            headers=headers
        )
        assert response.status_code == 200
        data = response.json()
        
        assert "alerts_checked" in data
        assert data["alerts_checked"] == True
        
        print("SMART ALERTS CHECK: Successfully triggered alerts check")

    def test_mark_notification_as_read(self, headers):
        """PUT /api/smart-notifications/{id}/read - Mark as read"""
        # First get notifications
        response = requests.get(
            f"{BASE_URL}/api/smart-notifications?limit=5",
            headers=headers
        )
        assert response.status_code == 200
        notifications = response.json()
        
        if not notifications:
            print("No notifications to mark as read, skipping test")
            pytest.skip("No notifications available")
        
        # Mark first notification as read
        notif_id = notifications[0]["id"]
        response = requests.put(
            f"{BASE_URL}/api/smart-notifications/{notif_id}/read",
            json={},
            headers=headers
        )
        assert response.status_code == 200
        
        print(f"MARK READ: Notification {notif_id} marked as read")


class TestIntegration:
    """Integration tests - GPS + Notifications"""
    
    @pytest.fixture(scope="class")
    def auth_token(self):
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        return response.json()["access_token"]
    
    @pytest.fixture(scope="class")
    def headers(self, auth_token):
        return {"Authorization": f"Bearer {auth_token}"}

    def test_gps_update_creates_alerts_for_after_hours(self, headers):
        """Test that GPS updates can trigger smart notifications"""
        # Get a vehicle
        response = requests.get(f"{BASE_URL}/api/vehicles", headers=headers)
        vehicles = response.json()
        if not vehicles:
            pytest.skip("No vehicles available")
        
        vehicle_id = vehicles[0]["id"]
        
        # Note: The alert for after-hours movement is generated based on server time
        # We're testing the endpoint works, the actual alert creation depends on time
        gps_data = {
            "latitude": 41.3290,
            "longitude": 19.8195,
            "speed": 60.0,
            "heading": 270.0,
            "ignition_on": True
        }
        
        response = requests.post(
            f"{BASE_URL}/api/vehicles/{vehicle_id}/gps",
            json=gps_data,
            headers=headers
        )
        assert response.status_code == 200
        
        # Verify GPS updated
        response = requests.get(f"{BASE_URL}/api/vehicles/gps/all", headers=headers)
        assert response.status_code == 200
        vehicles_gps = response.json()
        
        updated_vehicle = next((v for v in vehicles_gps if v["vehicle_id"] == vehicle_id), None)
        assert updated_vehicle is not None
        # Status should reflect the update (moving because speed > 5)
        print(f"INTEGRATION: Vehicle {vehicle_id} status after update: {updated_vehicle.get('status')}")

    def test_full_workflow(self, headers):
        """Test complete workflow: check vehicles, update GPS, check notifications"""
        # 1. Get all vehicles GPS
        response = requests.get(f"{BASE_URL}/api/vehicles/gps/all", headers=headers)
        assert response.status_code == 200
        vehicles = response.json()
        print(f"WORKFLOW Step 1: Found {len(vehicles)} vehicles")
        
        # 2. Get today's trips
        response = requests.get(f"{BASE_URL}/api/vehicles/gps/trips/today", headers=headers)
        assert response.status_code == 200
        trips = response.json()
        print(f"WORKFLOW Step 2: {trips['total_vehicles_tracked']} vehicles tracked today")
        
        # 3. Get notification summary
        response = requests.get(f"{BASE_URL}/api/smart-notifications/summary", headers=headers)
        assert response.status_code == 200
        summary = response.json()
        print(f"WORKFLOW Step 3: {summary['total_unread']} unread notifications")
        
        # 4. Trigger alerts check
        response = requests.post(f"{BASE_URL}/api/smart-alerts/check", json={}, headers=headers)
        assert response.status_code == 200
        
        # 5. Get updated notifications
        response = requests.get(f"{BASE_URL}/api/smart-notifications?limit=10", headers=headers)
        assert response.status_code == 200
        notifications = response.json()
        print(f"WORKFLOW Step 5: Latest {len(notifications)} notifications retrieved")
        
        print("WORKFLOW COMPLETE: All steps passed successfully")


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
