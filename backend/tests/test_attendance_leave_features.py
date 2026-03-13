"""
Test suite for Attendance Dashboard and Leave Management features (iteration 28)
Testing:
- /api/work-schedule - Work schedule configuration
- /api/attendance/dashboard - Real-time attendance dashboard
- /api/attendance/worker/{id} - Worker attendance details
- /api/report/labor-budget - Budget vs actual cost comparison
- /api/report/monthly-payroll - Monthly payroll report
- /api/leave-requests - CRUD for leave requests
- /api/leave-calendar - Calendar view of approved leaves
- /api/certificates/expiring - Expiring certificates list
"""

import pytest
import requests
import os
from datetime import datetime, timedelta

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')


class TestWorkSchedule:
    """Test work schedule configuration endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_work_schedule(self):
        """Test GET /api/work-schedule returns correct configuration"""
        response = requests.get(f"{BASE_URL}/api/work-schedule", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        # Validate work schedule structure
        assert "morning_start" in data
        assert "morning_end" in data
        assert "afternoon_start" in data
        assert "afternoon_end" in data
        assert "standard_hours" in data
        assert "overtime_rate" in data
        
        # Validate expected values
        assert data["morning_start"] == "08:00"
        assert data["morning_end"] == "12:00"
        assert data["afternoon_start"] == "13:00"
        assert data["afternoon_end"] == "16:00"
        assert data["standard_hours"] == 7  # 4 + 3 = 7 hours
        assert data["overtime_rate"] == 1.25  # +25% overtime
        print(f"Work schedule: {data['standard_hours']}h standard, {data['overtime_rate']} overtime rate")


class TestAttendanceDashboard:
    """Test real-time attendance dashboard endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_attendance_dashboard(self):
        """Test GET /api/attendance/dashboard returns real-time stats"""
        response = requests.get(f"{BASE_URL}/api/attendance/dashboard", headers=self.headers)
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        # Validate dashboard structure
        assert "today" in data
        assert "month" in data
        assert "per_cantiere" in data
        assert "work_schedule" in data
        
        # Validate today section
        today = data["today"]
        assert "date" in today
        assert "active_count" in today
        assert "completed_count" in today
        assert "absent_count" in today
        assert "labor_cost" in today
        assert "warnings" in today
        print(f"Today: {today['active_count']} active, {today['completed_count']} completed, {today['absent_count']} absent")
        
        # Validate month section
        month = data["month"]
        assert "period" in month
        assert "total_hours" in month
        assert "total_cost" in month
        assert "overtime_hours" in month
        assert "work_days" in month
        print(f"Month: {month['total_hours']}h total, {month['overtime_hours']}h overtime, €{month['total_cost']} cost")
        
        # Validate work_schedule is included
        assert data["work_schedule"]["standard_hours"] == 7
        assert data["work_schedule"]["overtime_rate"] == 1.25


class TestWorkerAttendance:
    """Test worker attendance details endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token and get a worker ID"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
        
        # Get a worker ID
        users_response = requests.get(f"{BASE_URL}/api/users?role=operaio", headers=self.headers)
        if users_response.status_code == 200 and users_response.json():
            self.worker_id = users_response.json()[0]["id"]
        else:
            self.worker_id = None
    
    def test_get_worker_attendance(self):
        """Test GET /api/attendance/worker/{id} returns worker details"""
        if not self.worker_id:
            pytest.skip("No workers found for testing")
        
        current_month = datetime.now().strftime("%Y-%m")
        response = requests.get(
            f"{BASE_URL}/api/attendance/worker/{self.worker_id}?month={current_month}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        # Validate structure
        assert "worker" in data
        assert "month" in data
        assert "summary" in data
        assert "presenze" in data
        
        # Validate worker info
        assert "id" in data["worker"]
        assert "name" in data["worker"]
        
        # Validate summary
        summary = data["summary"]
        assert "work_days" in summary
        assert "total_hours" in summary
        assert "regular_hours" in summary
        assert "overtime_hours" in summary
        assert "total_cost" in summary
        print(f"Worker {data['worker']['name']}: {summary['total_hours']}h, €{summary['total_cost']}")
    
    def test_worker_attendance_invalid_id(self):
        """Test GET /api/attendance/worker/{id} with invalid ID returns 404"""
        response = requests.get(
            f"{BASE_URL}/api/attendance/worker/invalid-worker-id",
            headers=self.headers
        )
        assert response.status_code == 404


class TestLaborBudgetReport:
    """Test labor budget vs actual cost report"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_labor_budget_report(self):
        """Test GET /api/report/labor-budget returns budget comparison"""
        current_month = datetime.now().strftime("%Y-%m")
        response = requests.get(
            f"{BASE_URL}/api/report/labor-budget?month={current_month}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        # Validate structure
        assert "month" in data
        assert "summary" in data
        assert "cantieri" in data
        
        # Validate summary
        summary = data["summary"]
        assert "total_budget" in summary
        assert "total_actual" in summary
        assert "total_variance" in summary
        assert "cantieri_over_budget" in summary
        assert "cantieri_count" in summary
        print(f"Budget: €{summary['total_budget']}, Actual: €{summary['total_actual']}, Variance: €{summary['total_variance']}")
        
        # Validate cantieri items (if any)
        if data["cantieri"]:
            cantiere = data["cantieri"][0]
            assert "cantiere_id" in cantiere
            assert "cantiere_name" in cantiere
            assert "budget" in cantiere
            assert "actual_cost" in cantiere
            assert "variance" in cantiere
            assert "variance_pct" in cantiere
            assert "over_budget" in cantiere
            assert "total_hours" in cantiere
            assert "workers_count" in cantiere
            print(f"First cantiere: {cantiere['cantiere_name']}, Budget: €{cantiere['budget']}, Actual: €{cantiere['actual_cost']}")


class TestMonthlyPayrollReport:
    """Test monthly payroll report split by cantieri/administrative"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_monthly_payroll_report(self):
        """Test GET /api/report/monthly-payroll returns payroll breakdown"""
        current_month = datetime.now().strftime("%Y-%m")
        response = requests.get(
            f"{BASE_URL}/api/report/monthly-payroll?month={current_month}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        # Validate structure
        assert "month" in data
        assert "summary" in data
        assert "cantieri" in data
        assert "administrative" in data
        
        # Validate summary
        summary = data["summary"]
        assert "cantieri_total" in summary
        assert "admin_total" in summary
        assert "grand_total" in summary
        print(f"Cantieri: €{summary['cantieri_total']}, Admin: €{summary['admin_total']}, Total: €{summary['grand_total']}")
        
        # Validate cantieri items structure (if any)
        if data["cantieri"]:
            cantiere = data["cantieri"][0]
            assert "cantiere_id" in cantiere
            assert "cantiere_name" in cantiere
            assert "total_hours" in cantiere
            assert "total_cost" in cantiere
            assert "worker_count" in cantiere


class TestLeaveRequests:
    """Test leave requests CRUD operations"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token and user ID"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.user = response.json()["user"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
        self.created_request_id = None
    
    def test_01_create_leave_request(self):
        """Test POST /api/leave-requests creates a new request"""
        start_date = (datetime.now() + timedelta(days=30)).strftime("%Y-%m-%d")
        end_date = (datetime.now() + timedelta(days=32)).strftime("%Y-%m-%d")
        
        request_data = {
            "user_id": self.user["id"],
            "leave_type": "ferie",
            "start_date": start_date,
            "end_date": end_date,
            "notes": "TEST_Leave_request_for_testing"
        }
        
        response = requests.post(
            f"{BASE_URL}/api/leave-requests",
            json=request_data,
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        assert "id" in data
        assert data["user_id"] == self.user["id"]
        assert data["leave_type"] == "ferie"
        assert data["start_date"] == start_date
        assert data["end_date"] == end_date
        assert data["status"] == "pending"
        assert data["days"] == 3  # 3 days inclusive
        print(f"Created leave request: {data['id']}, {data['days']} days")
        
        # Store ID for cleanup
        self.__class__.test_request_id = data["id"]
    
    def test_02_get_leave_requests(self):
        """Test GET /api/leave-requests returns list of requests"""
        response = requests.get(
            f"{BASE_URL}/api/leave-requests",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        assert isinstance(data, list)
        print(f"Found {len(data)} leave requests")
    
    def test_03_get_leave_requests_with_filter(self):
        """Test GET /api/leave-requests with status filter"""
        current_month = datetime.now().strftime("%Y-%m")
        response = requests.get(
            f"{BASE_URL}/api/leave-requests?status=pending&month={current_month}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        for req in data:
            assert req["status"] == "pending"
    
    def test_04_update_leave_request_approve(self):
        """Test PUT /api/leave-requests/{id} approves request"""
        if not hasattr(self.__class__, 'test_request_id'):
            pytest.skip("No test request created")
        
        response = requests.put(
            f"{BASE_URL}/api/leave-requests/{self.__class__.test_request_id}",
            json={"status": "approved"},
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        assert "message" in data
        print(f"Leave request approved: {data['message']}")
    
    def test_05_delete_leave_request(self):
        """Test DELETE /api/leave-requests/{id} deletes request"""
        if not hasattr(self.__class__, 'test_request_id'):
            pytest.skip("No test request created")
        
        response = requests.delete(
            f"{BASE_URL}/api/leave-requests/{self.__class__.test_request_id}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        print("Leave request deleted successfully")


class TestLeaveCalendar:
    """Test leave calendar endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_leave_calendar(self):
        """Test GET /api/leave-calendar returns calendar data"""
        current_month = datetime.now().strftime("%Y-%m")
        response = requests.get(
            f"{BASE_URL}/api/leave-calendar?month={current_month}",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        assert "month" in data
        assert "leaves" in data
        assert isinstance(data["leaves"], list)
        print(f"Leave calendar for {data['month']}: {len(data['leaves'])} approved leaves")


class TestExpiringCertificates:
    """Test expiring certificates endpoint"""
    
    @pytest.fixture(autouse=True)
    def setup(self):
        """Login to get auth token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "username": "dirigente",
            "password": "dirigente123"
        })
        assert response.status_code == 200, f"Login failed: {response.text}"
        self.token = response.json()["access_token"]
        self.headers = {"Authorization": f"Bearer {self.token}"}
    
    def test_get_expiring_certificates(self):
        """Test GET /api/certificates/expiring returns expiring docs"""
        response = requests.get(
            f"{BASE_URL}/api/certificates/expiring?days=30",
            headers=self.headers
        )
        assert response.status_code == 200, f"Failed: {response.text}"
        
        data = response.json()
        # Response structure: {threshold_days, count, items}
        assert "threshold_days" in data
        assert "count" in data
        assert "items" in data
        assert data["threshold_days"] == 30
        assert isinstance(data["items"], list)
        print(f"Found {data['count']} expiring certificates within {data['threshold_days']} days")
        
        # Validate item structure if any
        if data["items"]:
            item = data["items"][0]
            assert "type" in item
            assert "entity_type" in item
            assert "entity_name" in item
            assert "expiry_date" in item


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
